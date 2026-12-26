import { mealByHour } from '../domain/day'
import { scale, times } from '../domain/nutrition'
import { toHHMM } from '../domain/schedule'
import { localDate } from '../lib/dates'
import { db, favorites, foodLabel, type Favorite, type MealItem } from './db'
import { CATALOG_BY_ID } from './foodCatalog'

export type FavoriteItem = Favorite['items'][number]

const saved = () => favorites.where('id').startsWith('fav:').sortBy('name')

/** Las favoritas con los valores de hoy: si la persona corrigió un alimento, manda su versión. */
export async function listFavorites(): Promise<Favorite[]> {
  const [favs, foods] = await Promise.all([saved(), db.foods.toArray()])
  const own = new Map(foods.map((f) => [f.id, f]))
  return favs.map((fav) => ({
    ...fav,
    items: fav.items.map((i) => {
      const f = own.get(i.foodId)
      return f ? { foodId: i.foodId, grams: i.grams, name: foodLabel(f), ...times(f, 1) } : i
    }),
  }))
}

/** Borra un alimento. Las favoritas que lo llevan se quedan con sus últimos valores, no con los de cuando se guardaron. */
export const deleteFood = (id: string) =>
  db.transaction('rw', db.foods, db.profile, async () => {
    const favs = (await listFavorites()).filter((f) => f.items.some((i) => i.foodId === id))
    await favorites.bulkPut(favs)
    await db.foods.delete(id)
  })

const same = (a: string, b: string) => a.trim().toLocaleLowerCase('es') === b.trim().toLocaleLowerCase('es')
export const findFavorite = (list: Favorite[], name: string) => list.find((f) => same(f.name, name))

/** Guarda la favorita; con un nombre que ya existe la reemplaza. Devuelve cómo deshacerlo. */
export function saveFavorite(name: string, items: FavoriteItem[]) {
  return db.transaction('rw', db.profile, async () => {
    const prev = findFavorite(await saved(), name)
    const fav: Favorite = { id: prev?.id ?? `fav:${crypto.randomUUID()}`, name: name.trim(), items, createdAt: prev?.createdAt ?? new Date().toISOString() }
    await favorites.put(fav)
    return () => (prev ? favorites.put(prev) : favorites.delete(fav.id))
  })
}

/** Registra la favorita completa ahora mismo, en la comida que toca por la hora. Todo o nada. */
export async function logFavorite(fav: Favorite, now = new Date()) {
  const base = { localDate: localDate(now), mealType: mealByHour(now.getHours()), time: toHHMM(now.getHours() * 60 + now.getMinutes()), createdAt: now.toISOString() }
  const items: MealItem[] = fav.items.map((i) => ({ ...scale(i, i.grams), ...base, id: crypto.randomUUID(), foodId: i.foodId, foodName: i.name, grams: i.grams }))
  await db.transaction('rw', db.mealItems, () => db.mealItems.bulkAdd(items))
  return items
}

const item = (foodId: string, grams: number, name: string, kcal: number, protein_g: number, carbs_g: number, fat_g: number): FavoriteItem => ({ foodId, grams, name, kcal, protein_g, carbs_g, fat_g })
const ref = (id: string, grams: number) => item(id, grams, CATALOG_BY_ID[id].name, CATALOG_BY_ID[id].kcal, CATALOG_BY_ID[id].protein_g, CATALOG_BY_ID[id].carbs_g, CATALOG_BY_ID[id].fat_g)
/**
 * Ejemplo listo para guardar. Avena y plátano: catálogo (USDA). Algarrobina: Tablas Peruanas de Composición
 * de Alimentos (INS), código L15. Leche: USDA, 1 % de grasa; la etiqueta del cartón manda.
 */
export const IDEA = {
  name: 'Batido de avena, plátano y algarrobina',
  items: [
    ref('cat-avena', 80),
    item('', 20, 'Algarrobina', 368, 5.2, 85.5, 0.2), // 1 cucharada
    ref('cat-platano', 118), // 1 mediano
    item('', 103, 'Leche light', 42, 3.4, 5, 1), // 100 ml
  ],
}

/** Guarda el ejemplo y deja sus alimentos en la lista propia, para poder corregir sus valores. */
export const saveIdea = () =>
  db.transaction('rw', db.foods, db.profile, async () => {
    const mine = await db.foods.toArray()
    const items = IDEA.items.map((i) => {
      const own = mine.find((f) => f.id === i.foodId || f.name === i.name)
      // Id nuevo para lo que no es del catálogo: con uno fijo, otro teléfono pisaría al sincronizar los valores ya corregidos.
      return { ...i, foodId: own?.id ?? (i.foodId || crypto.randomUUID()), own }
    })
    await db.foods.bulkAdd(items.filter((i) => !i.own).map(({ foodId, grams: _g, own: _o, ...f }) => ({ ...f, id: foodId, source: 'referencia', createdAt: new Date().toISOString() })))
    return saveFavorite(IDEA.name, items.map(({ own: _o, ...i }) => i))
  })
