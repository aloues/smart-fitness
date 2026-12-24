/**
 * Reduce una foto a `max` px y la vuelve a codificar como JPEG.
 * Redibujarla en un canvas quita los metadatos (EXIF: ubicación, fecha, modelo del teléfono).
 */
export async function shrinkPhoto(file: Blob, max: number, quality: number) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' })
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bmp.width * k)
  canvas.height = Math.round(bmp.height * k)
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height)
  bmp.close()
  const blob = await new Promise<Blob>((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new Error('No se pudo procesar la foto'))), 'image/jpeg', quality))
  canvas.width = canvas.height = 0 // Safari no suelta la memoria del lienzo solo, y al agotarse deja imágenes en negro
  return new Uint8Array(await blob.arrayBuffer())
}

/** La foto reducida, en el formato que pide la IA. */
export async function compressPhoto(file: Blob, max = 1280, quality = 0.8): Promise<{ base64: string; mimeType: 'image/jpeg'; bytes: number }> {
  let bytes = await shrinkPhoto(file, max, quality)
  // La función acepta 700 000 caracteres (unos 525 KB): una foto con mucho detalle se baja un poco más.
  while (bytes.length > 500_000 && max > 700) bytes = await shrinkPhoto(file, (max = Math.round(max * 0.8)), quality)
  let bin = ''
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return { base64: btoa(bin), mimeType: 'image/jpeg', bytes: bytes.length }
}
