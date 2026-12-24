/** «2026:12:20 13:05:10», como la escriben las cámaras dentro del JPEG. */
export function exifDate(head: string) {
  const m = /(20\d\d):(\d\d):(\d\d) (\d\d):(\d\d):(\d\d)/.exec(head)
  return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]) : null
}

/** Cuándo se tomó una foto de la galería. El iPhone pone la hora de hoy en el archivo, así que primero se mira dentro. null = no se sabe. */
export async function photoDate(f: File, now = Date.now()) {
  const head = new TextDecoder('latin1').decode(await f.slice(0, 200_000).arrayBuffer().catch(() => new ArrayBuffer(0)))
  const d = exifDate(head) ?? new Date(f.lastModified)
  return Number.isFinite(d.getTime()) && d.getTime() <= now ? d : null
}
