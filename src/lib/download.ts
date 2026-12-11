export function download(name: string, content: BlobPart, type: string) {
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([content], { type })), download: name })
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000) // Safari lee el archivo después del clic
}
