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
export const PIECE_G: Record<string, number> = { 'cat-huevo': 50, 'cat-platano': 118, 'cat-manzana': 182, 'cat-palta': 200 }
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

const s = (food: string, role: Slot['role'], g?: number): Slot => ({ food: `cat-${food}`, role, g })

/** 3 opciones por comida; el plan del día rota entre ellas. */
/** Hasta 3 huevos; si falta proteína la pone el yogur sin grasa. Solo con huevo salían 8 y un 50 % más de kcal. */
const HUEVOS: Slot[] = [{ ...s('huevo', 'P'), max: 150 }, { ...s('yogur', 'P'), extra: true }]

export const TEMPLATES: Record<MealType, Slot[][]> = {
  desayuno: [
    [...HUEVOS, s('avena', 'C'), s('platano', 'fijo', 100), { ...s('mani', 'F'), extra: true }],
    [...HUEVOS, s('pan', 'C'), s('palta', 'F')],
    [s('yogur', 'P'), s('avena', 'C'), s('manzana', 'fijo', 120), s('mani', 'F')],
  ],
  almuerzo: [
    [s('pollo', 'P'), s('arroz', 'C'), s('brocoli', 'fijo', 120), s('aceite', 'F')],
    [s('res', 'P'), s('papa', 'C'), s('brocoli', 'fijo', 120), s('aceite', 'F')],
    [s('pescado', 'P'), s('quinua', 'C'), s('brocoli', 'fijo', 120), s('aceite', 'F')],
  ],
  cena: [
    [s('pollo', 'P'), s('camote', 'C'), s('brocoli', 'fijo', 100), s('aceite', 'F')],
    [s('atun', 'P'), s('arroz', 'C'), s('palta', 'F')],
    [s('pescado', 'P'), s('papa', 'C'), s('brocoli', 'fijo', 100), s('aceite', 'F')],
  ],
  snack: [
    [s('yogur', 'P'), s('platano', 'C'), s('mani', 'F')],
    [s('leche', 'P'), s('avena', 'C'), s('mani', 'F')],
    [s('yogur', 'P'), s('manzana', 'C'), s('mani', 'F')],
  ],
}
