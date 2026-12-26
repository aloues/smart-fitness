import type { PlanFood, Slot } from '../domain/plan'
import { plainText } from '../domain/aiMeal'
import type { Food, MealType } from './db'

/**
 * Valores por 100 g, peso en crudo salvo que diga otra cosa. Fuente: USDA FoodData Central (SR Legacy),
 * redondeados. Son referencias: la etiqueta de tu producto manda.
 */
const f = (id: string, name: string, kcal: number, protein_g: number, carbs_g: number, fat_g: number): PlanFood => ({ id: `cat-${id}`, name, kcal, protein_g, carbs_g, fat_g })

export const CATALOG: PlanFood[] = [
  f('pollo', 'Pechuga de pollo (cruda)', 120, 22.5, 0, 2.6),
  f('res', 'Carne de res magra (cruda)', 137, 21.4, 0, 5),
  f('pescado', 'Pescado blanco (crudo)', 82, 17.8, 0, 0.7),
  f('atun', 'Atún en agua (escurrido)', 116, 25.5, 0, 0.8),
  f('huevo', 'Huevo entero', 143, 12.6, 0.7, 9.5),
  f('yogur', 'Yogur griego natural sin grasa', 59, 10.2, 3.6, 0.4),
  f('leche', 'Leche descremada', 34, 3.4, 5, 0.1),
  f('arroz', 'Arroz blanco (crudo)', 365, 7.1, 80, 0.7),
  f('avena', 'Avena en hojuelas', 389, 16.9, 66.3, 6.9),
  f('quinua', 'Quinua (cruda)', 368, 14.1, 64.2, 6.1),
  f('papa', 'Papa (cruda)', 77, 2, 17.5, 0.1),
  f('camote', 'Camote (crudo)', 86, 1.6, 20.1, 0.1),
  f('pan', 'Pan integral', 252, 12.4, 42.7, 3.5),
  f('platano', 'Plátano de seda', 89, 1.1, 22.8, 0.3),
  f('manzana', 'Manzana', 52, 0.3, 13.8, 0.2),
  f('brocoli', 'Brócoli', 34, 2.8, 6.6, 0.4),
  f('palta', 'Palta', 160, 2, 8.5, 14.7),
  f('aceite', 'Aceite de oliva', 884, 0, 0, 100),
  f('mani', 'Mantequilla de maní', 588, 25, 20, 50),
]
/** Dónde se compra y cuánto pesa una pieza mediana (parte comestible, USDA), para la lista de compras. */
export const AISLES: Record<string, string[]> = {
  'Carnes y pescados': ['cat-pollo', 'cat-res', 'cat-pescado', 'cat-atun'],
  'Lácteos y huevos': ['cat-huevo', 'cat-yogur', 'cat-leche'],
  'Frutas y verduras': ['cat-papa', 'cat-camote', 'cat-platano', 'cat-manzana', 'cat-brocoli', 'cat-palta'],
  Abarrotes: ['cat-arroz', 'cat-avena', 'cat-quinua', 'cat-pan', 'cat-aceite', 'cat-mani'],
}
const PIECE_G: Record<string, number> = { 'cat-huevo': 50, 'cat-platano': 118, 'cat-manzana': 182, 'cat-palta': 200 }
const DENSITY: Record<string, number> = { 'cat-leche': 1.03, 'cat-aceite': 0.92 } // g por ml
/** Cantidad como se compra: piezas, ml o gramos, redondeada hacia arriba para que alcance. */
export function amount(id: string, grams: number) {
  const n = PIECE_G[id] && Math.ceil(grams / PIECE_G[id])
  if (n) return n === 1 ? '1 unidad' : `${n} unidades`
  const q = grams / (DENSITY[id] ?? 1)
  const [small, big] = DENSITY[id] ? ['ml', 'L'] : ['g', 'kg']
  return q > 950 ? `${(Math.ceil(q / 100) / 10).toLocaleString('es-PE')} ${big}` : `${Math.ceil(q / 50) * 50} ${small}`
}
export const CATALOG_BY_ID = Object.fromEntries(CATALOG.map((x) => [x.id, x]))

/** Cómo se sirve cada alimento: la unidad casera y su peso (USDA), y qué fracción se puede partir. Lo que no está aquí se pesa en gramos. */
const UNITS: Record<string, { g: number; part: number; one: string; many: string }> = {
  'cat-huevo': { g: 50, part: 1, one: 'unidad', many: 'unidades' },
  'cat-pan': { g: 32, part: 1, one: 'rebanada', many: 'rebanadas' },
  'cat-platano': { g: 118, part: 0.5, one: 'unidad', many: 'unidades' },
  'cat-manzana': { g: 182, part: 0.5, one: 'unidad', many: 'unidades' },
  'cat-palta': { g: 200, part: 0.25, one: 'unidad', many: 'unidades' },
  'cat-aceite': { g: 4.5, part: 1, one: 'cucharadita', many: 'cucharaditas' },
  'cat-mani': { g: 16, part: 0.5, one: 'cucharada', many: 'cucharadas' },
}
/** Comida ya cocida, como se sirve, con una porción normal en gramos. Mismas referencias (USDA, redondeadas) que usa la función analyze-meal. */
const COOKED = ([
  ['arroz', 'Arroz blanco (cocido)', 130, 2.7, 28.2, 0.3, 160],
  ['pollo', 'Pechuga de pollo (cocida)', 165, 31, 0, 3.6, 120],
  ['pollo-asado', 'Pollo asado con piel', 239, 27.3, 0, 13.6, 150],
  ['res', 'Carne de res (cocida)', 215, 27, 0, 11, 120],
  ['pescado', 'Pescado a la plancha', 110, 23, 0, 1.5, 120],
  ['pescado-frito', 'Pescado frito rebozado', 230, 15, 17, 12, 120],
  ['huevo', 'Huevo sancochado', 155, 12.6, 1.1, 10.6, 50],
  ['huevo-frito', 'Huevo frito', 196, 13.6, 0.8, 14.8, 50],
  ['papa', 'Papa sancochada', 87, 1.9, 20.1, 0.1, 150],
  ['papas-fritas', 'Papas fritas', 312, 3.4, 41, 15, 120],
  ['camote', 'Camote (cocido)', 76, 1.4, 17.7, 0.1, 150],
  ['yuca', 'Yuca (cocida)', 160, 1.4, 38, 0.3, 150],
  ['choclo', 'Choclo (cocido)', 96, 3.4, 21, 1.5, 100],
  ['lentejas', 'Lentejas (cocidas)', 116, 9, 20, 0.4, 120],
  ['frejoles', 'Frejoles (cocidos)', 132, 8.9, 23.7, 0.5, 120],
  ['fideos', 'Fideos (cocidos)', 158, 5.8, 30.9, 0.9, 150],
  ['quinua', 'Quinua (cocida)', 120, 4.4, 21.3, 1.9, 150],
  ['pan', 'Pan francés', 272, 10.8, 52, 2.4, 35],
  ['queso', 'Queso fresco', 299, 18, 3, 24, 30],
] as const).map(([id, name, kcal, protein_g, carbs_g, fat_g, servingG]) => ({ id: `ref-${id}`, name, kcal, protein_g, carbs_g, fat_g, servingG }))

/** Alimentos básicos que se pueden buscar sin crearlos. */
export const BASICS: Food[] = [...COOKED, ...CATALOG.map((x) => ({ ...x, servingG: UNITS[x.id]?.g }))].map((x) => ({ ...x, source: 'referencia', createdAt: '' }))
/** Los propios y, detrás, los básicos que la persona no tenga ya: si corrigió uno o tiene otro con ese nombre, manda el suyo. */
export function withBasics(own: Food[]): Food[] {
  const mine = new Set(own.flatMap((x) => [x.id, plainText(x.name)]))
  return [...own, ...BASICS.filter((x) => !mine.has(x.id) && !mine.has(plainText(x.name)))]
}

/** El catálogo del plan con los valores que la persona corrigió, para prever lo mismo que se registra. shortcut: si borró un dato, el plan usa el de referencia. */
export function planCatalog(own: Food[]): typeof CATALOG_BY_ID {
  const mine = new Map(own.map((f) => [f.id, f]))
  return Object.fromEntries(
    CATALOG.map((x) => {
      const f = mine.get(x.id)
      return [x.id, f ? { ...x, kcal: f.kcal ?? x.kcal, protein_g: f.protein_g ?? x.protein_g, carbs_g: f.carbs_g ?? x.carbs_g, fat_g: f.fat_g ?? x.fat_g } : x]
    }),
  )
}

const FRACTION: Record<string, string> = { 0.25: '¼', 0.5: '½', 0.75: '¾' }
/** «2 rebanadas», «½ unidad», «250 ml» o los gramos si no hay una medida casera clara. */
export function serving(id: string, grams: number) {
  const u = UNITS[id]
  if (!u) return id === 'cat-leche' ? `${Math.round(grams / DENSITY[id] / 10) * 10} ml` : `${Math.round(grams)} g`
  const n = Math.round(grams / u.g / u.part) * u.part
  return `${Math.floor(n) || ''}${FRACTION[n % 1] ?? ''} ${n > 1 ? u.many : u.one}`
}
/** El peso, cuando la medida casera no lo dice ya. */
export const weightOf = (id: string, grams: number) => (UNITS[id] ? `${Math.round(grams)} g` : null)

const STEP: Record<string, number> = { 'cat-leche': 51.5, 'cat-yogur': 25, 'cat-papa': 25, 'cat-camote': 25, 'cat-brocoli': 25 }
const s = (food: string, role: Slot['role'], more: Partial<Slot> = {}): Slot => {
  const id = `cat-${food}`
  return { food: id, role, step: UNITS[id] ? UNITS[id].g * UNITS[id].part : (STEP[id] ?? 10), ...more }
}

/** De 2 a 3 huevos; si falta proteína la pone el yogur sin grasa. Solo con huevo salían 8 y un 50 % más de kcal. */
const HUEVOS: Slot[] = [s('huevo', 'P', { min: 100, max: 150 }), s('yogur', 'P', { extra: true, min: 75, max: 300 })]
const PLATANO = s('platano', 'C', { max: 236 })
/** Lo que falta de carbohidratos cuando la fruta o el pan ya son una porción normal. */
const mas = (food: string, min: number, max?: number) => s(food, 'C', { extra: true, min, max })

/** 3 opciones por comida; el plan del día rota entre ellas. */
export const TEMPLATES: Record<MealType, Slot[][]> = {
  desayuno: [
    [...HUEVOS, s('avena', 'C', { max: 120 }), s('platano', 'fijo', { g: 118 }), s('mani', 'F', { extra: true })],
    [...HUEVOS, s('pan', 'C', { min: 32, max: 128 }), mas('platano', 59, 236), s('palta', 'F')],
    [s('yogur', 'P'), s('avena', 'C', { max: 120 }), s('manzana', 'fijo', { g: 182 }), s('mani', 'F')],
  ],
  almuerzo: [
    [s('pollo', 'P'), s('arroz', 'C'), s('brocoli', 'fijo', { g: 125 }), s('aceite', 'F')],
    [s('res', 'P'), s('papa', 'C', { max: 400 }), mas('arroz', 20), s('brocoli', 'fijo', { g: 125 }), s('aceite', 'F')],
    [s('pescado', 'P'), s('quinua', 'C'), s('brocoli', 'fijo', { g: 125 }), s('aceite', 'F')],
  ],
  cena: [
    [s('pollo', 'P'), s('camote', 'C', { max: 400 }), mas('arroz', 20), s('brocoli', 'fijo', { g: 100 }), s('aceite', 'F')],
    [s('atun', 'P'), s('arroz', 'C'), s('palta', 'F')],
    [s('pescado', 'P'), s('papa', 'C', { max: 400 }), mas('arroz', 20), s('brocoli', 'fijo', { g: 100 }), s('aceite', 'F')],
  ],
  snack: [
    [s('yogur', 'P'), PLATANO, mas('avena', 10), s('mani', 'F')],
    [s('leche', 'P', { max: 309 }), s('yogur', 'P', { extra: true, min: 50 }), s('avena', 'C'), s('mani', 'F')],
    [s('yogur', 'P'), s('manzana', 'C', { max: 182 }), mas('avena', 10), s('mani', 'F')],
  ],
}
