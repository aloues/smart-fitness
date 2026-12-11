import { normalizeBarcode } from '../domain/barcode'

/** Safari no trae lector de códigos: se usa ZXing. Pesa, así que solo se descarga al abrir el escáner. */
const load = () =>
  Promise.all([import('zxing-wasm/reader'), import('zxing-wasm/reader/zxing_reader.wasm?url')]).then(async ([z, wasm]) => {
    // Por defecto la librería baja su motor de un servidor ajeno; aquí se sirve con la app.
    try {
      await z.prepareZXingModule({ overrides: { locateFile: () => wasm.default }, fireImmediately: true })
    } catch (e) {
      z.purgeZXingModule() // si no, la librería recordaría la descarga fallida
      throw e
    }
    return z
  })
let ready: ReturnType<typeof load> | undefined
/** Una sola vez por visita; si falla la descarga, el siguiente intento vuelve a probar. */
export const loadReader = () =>
  (ready ??= load().catch((e) => {
    ready = undefined
    throw e
  }))

/** Código de producto válido en una foto o un cuadro de video, o null. */
export async function readBarcode(input: Blob | ImageData) {
  const found = await (await loadReader()).readBarcodes(input, { formats: ['EAN13', 'EAN8', 'UPCA'], maxNumberOfSymbols: 1 })
  return found.length ? normalizeBarcode(found[0].text) : null
}
