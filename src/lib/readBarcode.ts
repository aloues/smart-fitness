import { normalizeBarcode } from '../domain/barcode'

/** Safari no trae lector de códigos: se usa ZXing. Pesa, así que solo se descarga al abrir el escáner. */
const reader = () =>
  Promise.all([import('zxing-wasm/reader'), import('zxing-wasm/reader/zxing_reader.wasm?url')]).then(([z, wasm]) => {
    // Por defecto la librería baja su motor de un servidor ajeno; aquí se sirve con la app.
    z.prepareZXingModule({ overrides: { locateFile: () => wasm.default } })
    return z
  })

/** Código de producto válido en una foto o un cuadro de video, o null. */
export async function readBarcode(input: Blob | ImageData) {
  const found = await (await reader()).readBarcodes(input, { formats: ['EAN13', 'EAN8', 'UPCA'], maxNumberOfSymbols: 1 })
  return found.length ? normalizeBarcode(found[0].text) : null
}
