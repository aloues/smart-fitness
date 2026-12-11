export function download(name: string, content: BlobPart, type: string) {
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([content], { type })), download: name })
  a.click()
  URL.revokeObjectURL(a.href)
}
