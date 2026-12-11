// Análisis de comidas con IA (Gemini, vía la Edge Function `analyze-meal`). Requiere cuenta y consentimiento.
import { FunctionsHttpError } from '@supabase/supabase-js'
import { sanitizeAiItems, sanitizeLabel, type AiItem } from '../domain/aiMeal'
import { hasConsent, recordConsent, syncConsents } from './consent'
import { cloud, currentUid } from './sync'

let waiting: File | null = null
/** La foto se toma en la hoja «Registrar» y se analiza en la pantalla del plato: aquí espera entre las dos. */
export const handPhoto = (f: File) => void (waiting = f)
export const takePhoto = () => {
  const f = waiting
  waiting = null
  return f
}

export const setAiConsent = (uid: string, yes: boolean) => recordConsent(['ia'], yes ? 'botón antes de usar la IA' : 'botón en Ajustes', uid, yes ? 'acepta' : 'retira')

type Image = { base64: string; mimeType: string }
async function ask(body: { kind?: 'etiqueta'; text?: string; image?: string; mimeType?: string }): Promise<unknown> {
  if (!cloud) throw new Error('Esta versión no tiene la nube configurada.')
  const uid = await currentUid()
  if (!uid) throw new Error('Inicia sesión para usar la IA.')
  // El permiso se comprueba en la cuenta antes de enviar: pudo retirarse en otro dispositivo.
  await syncConsents(cloud, uid).catch(() => {
    throw new Error('No se pudo conectar con la IA. Revisa tu conexión.')
  })
  if (!hasConsent('ia', uid)) throw new Error('Primero acepta el uso de la IA.')
  const { data, error } = await cloud.functions.invoke('analyze-meal', { body })
  if (error) {
    // El mensaje de la función ya viene en español y pensado para el usuario.
    const msg = error instanceof FunctionsHttpError ? ((await error.context.json().catch(() => null)) as { error?: string } | null)?.error : null
    throw new Error(msg ?? 'No se pudo conectar con la IA. Revisa tu conexión.')
  }
  return data
}

export const analyzeMeal = async (input: { text?: string; image?: Image }) =>
  sanitizeAiItems(await ask({ text: input.text, image: input.image?.base64, mimeType: input.image?.mimeType })) satisfies AiItem[]

/** Lee la tabla nutricional de un envase. null = no se ve una tabla en la foto. */
export async function readLabel(image: Image) {
  const data = await ask({ kind: 'etiqueta', image: image.base64, mimeType: image.mimeType })
  return sanitizeLabel(data)
}
