// Envía los avisos que tocan. La llama la base cada vez que hay algo pendiente (ver la migración push), no la app.
// Se despliega con verify_jwt = false: quien llama se identifica con la clave que vive en Vault.
// Secreto (Dashboard → Edge Functions → Secrets): VAPID_KEYS, la línea que da `node scripts/vapid.mjs`.
import { createClient } from 'npm:@supabase/supabase-js@2.120.0'
import * as webpush from 'npm:web-push@4.0.0'

const AHEAD = 20 // segundos de adelanto con que se toman; se espera a la hora exacta
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' }
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

const secretKey = () => {
  try {
    return JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}').default ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  } catch {
    return Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  }
}

type Job = { user_id: string; slot: number; at: string; title: string; body: string; url: string }
type Sub = { created_at: string; user_id: string; endpoint: string; p256dh: string; auth: string }

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  let vapid: { publicKey: string; privateKey: string }
  try {
    vapid = JSON.parse(Deno.env.get('VAPID_KEYS') ?? '')
  } catch {
    return json({ error: 'Los avisos aún no están configurados.' }, 503)
  }
  // La clave pública la necesita el teléfono para suscribirse; no es secreta.
  if (req.method === 'GET') return json({ key: vapid.publicKey })
  if (req.method !== 'POST') return json({ error: 'Método no permitido.' }, 405)

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, secretKey()!, { auth: { persistSession: false } })
  const { data: ok } = await admin.rpc('push_ok', { p_secret: req.headers.get('x-push-secret') ?? '' })
  if (ok !== true) return json({ error: 'No autorizado.' }, 401)

  const { data, error } = await admin.rpc('push_claim', { p_ahead: AHEAD })
  if (error) return json({ error: 'No se pudieron leer los avisos.' }, 500)
  const jobs = (data ?? []) as Job[]
  if (!jobs.length) return json({ sent: 0 })
  const { data: subs, error: subsErr } = await admin.from('push_subs').select('user_id,endpoint,p256dh,auth,created_at').in('user_id', [...new Set(jobs.map((j) => j.user_id))])

  const deliver = async (sub: Sub, job: Job) => {
    const d = webpush.generateRequestDetails(
      { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
      JSON.stringify({ title: job.title, body: job.body, url: job.url, tag: job.slot === 0 ? 'descanso' : `${job.title}|${Date.parse(job.at)}` }),
      // Pasado ese tiempo Apple o Google lo descartan: un aviso tardío solo confunde.
      { vapidDetails: { subject: 'https://aloues.github.io/smart-fitness/', ...vapid }, urgency: 'high', TTL: job.slot === 0 ? 30 : 600 },
    )
    const r = await fetch(d.endpoint, { method: 'POST', headers: d.headers as Record<string, string>, body: d.body, redirect: 'error', signal: AbortSignal.timeout(10_000) })
    await r.body?.cancel()
    // El teléfono quitó el permiso o borró la app. Recién suscrito, Google puede decir lo mismo unos segundos: ahí se reintenta.
    if ((r.status === 404 || r.status === 410) && Date.now() - Date.parse(sub.created_at) > 5 * 60_000) {
      await admin.from('push_subs').delete().eq('user_id', sub.user_id).eq('endpoint', sub.endpoint)
      return 0
    }
    if (!r.ok) throw new Error(`${new URL(sub.endpoint).host} ${r.status}`)
    return 1
  }

  const results = await Promise.all(
    jobs.map(async (job) => {
      const wait = Date.parse(job.at) - Date.now()
      if (wait > 0) await new Promise((go) => setTimeout(go, wait))
      // Mientras se esperaba pudo cancelarse (se saltó el descanso) o ser ya otro aviso.
      const { data: now } = await admin.from('push_jobs').select('at,title').eq('user_id', job.user_id).eq('slot', job.slot).maybeSingle()
      if (!now || Date.parse(now.at) !== Date.parse(job.at) || now.title !== job.title) return 0
      const mine = ((subs ?? []) as Sub[]).filter((s) => s.user_id === job.user_id).slice(0, 10)
      const done = await Promise.allSettled(mine.map((s) => deliver(s, job)))
      const failed = done.filter((r) => r.status === 'rejected')
      if (subsErr || failed.length) {
        console.error('push', subsErr?.message ?? failed.map((r) => String((r as PromiseRejectedResult).reason)))
        // Se intenta otra vez en la siguiente vuelta. A quien ya le llegó no se le repite: lleva la misma etiqueta.
        await admin.from('push_jobs').update({ sent_at: null }).eq('user_id', job.user_id).eq('slot', job.slot).eq('at', job.at)
      }
      return done.reduce((n: number, r) => n + (r.status === 'fulfilled' ? r.value : 0), 0)
    }),
  )
  return json({ sent: results.reduce((a, b) => a + b, 0) })
})
