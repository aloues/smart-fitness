import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { SupabaseClient } from '@supabase/supabase-js'
import { beforeEach, expect, it, vi } from 'vitest'
import App from '../../App'
import { CONSENTS, consentLog, hasAccepted, hasConsent, recordConsent, syncConsents, VERSIONS } from '../../data/consent'
import { db } from '../../data/db'
import { LEGAL } from './docs'
import analyzeMeal from '../../../supabase/functions/analyze-meal/index.ts?raw'

vi.mock('./responsable', () => ({ RESPONSABLE: { nombre: 'Nombre', domicilio: 'Domicilio', correo: 'correo@ejemplo.com', bancoDeDatos: null } }))

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
  localStorage.removeItem(CONSENTS)
  window.location.hash = '#/'
})

it('sin las dos casillas no se entra; al aceptar queda qué, qué versión, cuándo y cómo', async () => {
  const u = userEvent.setup()
  render(<App />)
  const go = await screen.findByRole('button', { name: 'Aceptar y continuar' })
  const [terms, privacy] = [screen.getByRole('checkbox', { name: /términos/ }), screen.getByRole('checkbox', { name: /privacidad/ })]
  expect(terms).not.toBeChecked()
  expect(privacy).not.toBeChecked()
  await u.click(privacy)
  expect(go).toBeDisabled()
  await u.click(terms)
  await u.click(go)
  expect(await screen.findByRole('navigation', { name: 'Principal' })).toBeInTheDocument()
  expect(consentLog()).toMatchObject([
    { doc: 'terminos', version: LEGAL.terminos.version, action: 'acepta', how: 'casillas al abrir la app', accepted_at: expect.stringMatching(/^20/) },
    { doc: 'privacidad', version: LEGAL.privacidad.version, action: 'acepta', how: 'casillas al abrir la app' },
  ])
})

it('una versión anterior o un registro dañado no valen, y retirar el permiso cuenta', () => {
  localStorage.setItem(CONSENTS, JSON.stringify(['terminos', 'privacidad'].map((doc) => ({ id: doc, doc, version: '2020-01-01', action: 'acepta', how: 'x', accepted_at: '' }))))
  expect(hasAccepted()).toBe(false)
  localStorage.setItem(CONSENTS, '{roto')
  expect(hasAccepted()).toBe(false)
  recordConsent(['ia'], 'a')
  expect(hasConsent('ia')).toBe(true)
  recordConsent(['ia'], 'b', undefined, 'retira')
  expect(hasConsent('ia')).toBe(false)
  expect(consentLog()).toHaveLength(2) // se añade, no se reemplaza
})

/** Tabla `consents` de mentira: guarda en orden de llegada y no repite ids. */
const server = () => {
  const rows: Record<string, unknown>[] = []
  const t = {
    rows,
    down: false,
    client: {
      from: () => ({
        upsert: async (n: Record<string, unknown>[]) => (t.down ? { error: new Error('red') } : (rows.push(...n.filter((r) => !rows.some((x) => x.id === r.id))), { error: null })),
        select: () => ({ eq: (_c: string, uid: string) => ({ order: async () => ({ data: rows.filter((r) => r.user_id === uid).map(({ user_id: _u, ...r }) => r), error: null }) }) }),
      }),
    } as unknown as SupabaseClient,
  }
  return t
}

it('la aceptación es de una sola cuenta: ni la de otra persona ni la de «sin cuenta» sirven o se suben', async () => {
  const s = server()
  recordConsent(['terminos', 'privacidad'], 'sin cuenta')
  recordConsent(['terminos', 'privacidad'], 'x', 'ana')
  expect([hasAccepted(), hasAccepted('ana'), hasAccepted('beto')]).toEqual([true, true, false])
  await syncConsents(s.client, 'beto')
  expect(s.rows).toHaveLength(0)
  s.down = true
  await expect(syncConsents(s.client, 'ana')).rejects.toThrow('red')
  s.down = false
  await syncConsents(s.client, 'ana')
  await syncConsents(s.client, 'ana')
  expect(s.rows).toMatchObject([{ doc: 'terminos', user_id: 'ana' }, { doc: 'privacidad', user_id: 'ana' }])
  expect(s.rows[0]).not.toHaveProperty('sent')
  expect(hasAccepted()).toBe(true)
})

it('retirar la IA en un teléfono vale en el otro, aunque su reloj esté adelantado', async () => {
  const s = server()
  recordConsent(['ia'], 'a', 'ana')
  await syncConsents(s.client, 'ana')
  s.rows.push({ id: 'otro', doc: 'ia', version: LEGAL.terminos.version, action: 'retira', how: 'b', accepted_at: '2020-01-01T00:00:00Z', user_id: 'ana' })
  expect(hasConsent('ia', 'ana')).toBe(true)
  await syncConsents(s.client, 'ana')
  expect(hasConsent('ia', 'ana')).toBe(false)
})

it('un «sí» a la IA guardado sin conexión no revive un permiso retirado después en otro teléfono', async () => {
  const s = server()
  recordConsent(['ia'], 'a', 'ana')
  await syncConsents(s.client, 'ana')
  recordConsent(['ia'], 'sin conexión', 'ana')
  s.rows.push({ id: 'otro', doc: 'ia', version: LEGAL.terminos.version, action: 'retira', how: 'b', accepted_at: '2020-01-01T00:00:00Z', user_id: 'ana' })
  await syncConsents(s.client, 'ana')
  expect(hasConsent('ia', 'ana')).toBe(false)
  expect(s.rows).toHaveLength(2)
  recordConsent(['ia'], 'otra vez', 'ana')
  await syncConsents(s.client, 'ana')
  expect(hasConsent('ia', 'ana')).toBe(true)
})

it('la función del servidor exige la misma versión del permiso de IA que la app', () => {
  expect(analyzeMeal).toContain(`IA_VERSION = '${VERSIONS.ia}'`)
})

// Cada aceptación guarda la versión: si el texto cambia sin cambiar la fecha, ya no se sabría qué se aceptó.
// Si esta prueba falla: sube la fecha del documento (VERSIONS en data/consent.ts) y actualiza aquí su huella.
it('el texto de cada versión no cambia sin subir la fecha', async () => {
  const prints = await Promise.all(Object.entries(LEGAL).map(async ([id, { version, body: Body }]) => {
    const { container, unmount } = render(<Body />)
    const text = new TextEncoder().encode(container.textContent ?? '')
    unmount()
    const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', text))].slice(0, 6).map((b) => b.toString(16).padStart(2, '0')).join('')
    return `${id} ${version} ${hash}`
  }))
  expect(prints).toMatchInlineSnapshot(`
    [
      "terminos 2026-12-11 9e144e14894d",
      "privacidad 2026-12-11 a3cb2dcf62e6",
      "cookies 2026-12-11 83abe8bf988a",
      "reembolsos 2026-12-11 a21cc92005f6",
    ]
  `)
})
