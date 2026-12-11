// Análisis de comidas con IA (Gemini, vía la Edge Function `analyze-meal`). Requiere cuenta y consentimiento.
import { FunctionsHttpError } from '@supabase/supabase-js'
import { sanitizeAiItems, type AiItem } from '../domain/aiMeal'
import { cloud } from './sync'

const CONSENT = 'sf-ai-consent'
let waiting: File | null = null
/** La foto se toma en la hoja «Registrar» y se analiza en la pantalla del plato: aquí espera entre las dos. */
export const handPhoto = (f: File) => void (waiting = f)
export const takePhoto = () => {
  const f = waiting
  waiting = null
  return f
}

export const hasAiConsent = () => localStorage.getItem(CONSENT) === 'si'
export const setAiConsent = (yes: boolean) => (yes ? localStorage.setItem(CONSENT, 'si') : localStorage.removeItem(CONSENT))

export async function analyzeMeal(input: { text?: string; image?: { base64: string; mimeType: string } }): Promise<AiItem[]> {
  if (!cloud) throw new Error('Esta versión no tiene la nube configurada.')
  if (!hasAiConsent()) throw new Error('Primero acepta el uso de la IA.')
  const { data, error } = await cloud.functions.invoke('analyze-meal', {
    body: { text: input.text, image: input.image?.base64, mimeType: input.image?.mimeType },
  })
  if (error) {
    // El mensaje de la función ya viene en español y pensado para el usuario.
    const msg = error instanceof FunctionsHttpError ? ((await error.context.json().catch(() => null)) as { error?: string } | null)?.error : null
    throw new Error(msg ?? 'No se pudo conectar con la IA. Revisa tu conexión.')
  }
  return sanitizeAiItems(data)
}
