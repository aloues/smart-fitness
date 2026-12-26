// Entrega la agenda (.ics) a Google, Apple u Outlook: GET /calendar/<clave>.ics
// Se despliega con verify_jwt = false: esos servicios no pueden iniciar sesión; quien trae la clave de 64 caracteres, la lee. Solo lectura.
import { createClient } from 'npm:@supabase/supabase-js@2.120.0'

const secretKey = () => {
  try {
    return JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}').default ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  } catch {
    return Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  }
}
const say = (text: string, status: number) => new Response(text, { status, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } })

Deno.serve(async (req) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return say('Método no permitido.', 405)
  const key = /\/([0-9a-f]{64})\.ics$/.exec(new URL(req.url).pathname)?.[1]
  if (!key) return say('No existe.', 404)
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, secretKey()!, { auth: { persistSession: false } })
  const { data, error } = await admin.from('calendar_feeds').select('ics').eq('key', key).maybeSingle()
  // Con 503 el calendario conserva lo que tenía y lo intenta después; con 404 entiende que ya no existe.
  if (error) return say('Inténtalo más tarde.', 503)
  if (!data) return say('No existe.', 404)
  return new Response(req.method === 'HEAD' ? null : data.ics, {
    headers: { 'Content-Type': 'text/calendar; charset=utf-8', 'Cache-Control': 'private, no-cache', 'X-Content-Type-Options': 'nosniff', 'X-Robots-Tag': 'noindex' },
  })
})
