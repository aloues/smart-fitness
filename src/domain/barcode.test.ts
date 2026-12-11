import { expect, it } from 'vitest'
import { normalizeBarcode, parseProduct } from './barcode'
import { energyMismatch, recipePer100, scale, sumExtras } from './nutrition'

it('valida el dígito de control y unifica UPC-A con EAN-13', () => {
  expect(normalizeBarcode('3017620422003')).toBe('3017620422003')
  expect(normalizeBarcode('3017620422004')).toBeNull()
  expect(normalizeBarcode('036000291452')).toBe('0036000291452')
  expect(normalizeBarcode('9638 5074')).toBe('96385074')
  expect(normalizeBarcode('abc')).toBeNull()
  expect(normalizeBarcode('')).toBeNull()
})

it('lee la ficha: kJ a kcal, sodio a mg, y lo ausente o absurdo queda sin dato', () => {
  const p = parseProduct({ product: { product_name: 'Galleta', brands: 'Marca, Otra', serving_quantity: '30', nutriments: { energy_100g: 2092, proteins_100g: '6.3', carbohydrates_100g: 1700, sodium_100g: 0.0428, fiber_100g: '' } } }, '1')!
  expect(p).toMatchObject({ name: 'Galleta', brand: 'Marca', servingG: 30, kcal: 500, protein_g: 6.3, carbs_g: null, fat_g: null, sodium_mg: 42.8, fiber_g: null })
  expect(parseProduct({ status: 0 }, '1')).toBeNull()
  expect(parseProduct(null, '1')).toBeNull()
})

const base = { kcal: 100, protein_g: 5, carbs_g: 15, fat_g: 2 }

it('avisa solo cuando la energía se aleja de los macros', () => {
  expect(energyMismatch(base)).toBeNull()
  expect(energyMismatch({ ...base, kcal: 300 })).toBe(98)
  expect(energyMismatch({ ...base, kcal: 300, fat_g: null })).toBeNull()
})

it('los nutrientes extra se escalan y se suman diciendo cuántos alimentos los traen', () => {
  const salado = scale({ ...base, sodium_mg: 400, fiber_g: null }, 50)
  expect(salado.sodium_mg).toBe(200)
  expect('fiber_g' in salado).toBe(false)
  expect(sumExtras([salado, scale(base, 100)]).find((e) => e.key === 'sodium_mg')).toMatchObject({ value: 200, known: 1 })
})

it('una receta solo tiene un nutriente extra si todos sus ingredientes lo traen', () => {
  const r = recipePer100([
    { per100: { ...base, sodium_mg: 100, fiber_g: 2 }, grams: 100 },
    { per100: { ...base, sodium_mg: 300 }, grams: 100 },
  ])!
  expect(r.per100.sodium_mg).toBe(200)
  expect(r.per100.fiber_g).toBeUndefined()
})
