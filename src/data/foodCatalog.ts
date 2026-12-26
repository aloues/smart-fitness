import type { PlanFood, Slot } from '../domain/plan'
import type { MealType } from './db'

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
