// Open Food Facts (datos ODbL): base pública de productos envasados. Solo se envía el código de barras.
import { parseProduct } from '../domain/barcode'

const FIELDS = 'product_name,product_name_es,brands,serving_quantity,nutriments'
export const productUrl = (code: string) => `https://world.openfoodfacts.org/product/${code}`

/** Ficha del producto, o null si no está en la base. Lanza un mensaje para el usuario si no se pudo consultar. */
export async function lookupProduct(code: string) {
  const res = await fetch(`https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=${FIELDS}`, { signal: AbortSignal.timeout(12_000), referrerPolicy: 'no-referrer', credentials: 'omit' }).catch(() => null)
  if (res?.status === 404) return null
  const data = res?.ok ? await res.json().catch(() => null) : null
  if (!data) throw new Error(res ? 'Open Food Facts no responde ahora.' : 'No hay conexión para buscar el producto.')
  return parseProduct(data, code)
}
