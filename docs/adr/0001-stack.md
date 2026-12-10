# ADR 0001 — Stack inicial y orden de construcción

Fecha: 2026-12-09 · Estado: aceptada

## Decisión

- **Frontend:** React 19 + TypeScript + Vite 8, PWA con vite-plugin-pwa, HashRouter y `base: './'` (sirve en GitHub Pages bajo `/<repo>/` sin 404 al recargar).
- **Datos:** primero local en el dispositivo (Dexie/IndexedDB). Supabase (Auth + Postgres/RLS) se agrega cuando el usuario conecte su cuenta; la capa local queda como caché offline y outbox.
- **Estilos:** CSS propio con tokens, sin Tailwind ni librería de componentes hasta que haga falta. Tipografía del sistema (sin cargar fuentes externas).
- **Pruebas:** Vitest + Testing Library + fake-indexeddb; Playwright para revisión en navegador.

## Por qué

- Es lo que pide `MASTER_PROMPT.md` §8, con el menor número de dependencias.
- Empezar local permite una app usable y probada sin crear cuentas ni claves; Supabase exige que el usuario inicie sesión, y no se puede hacer por él.

## Diseño (tokens)

Revisado con la skill ui-ux-pro-max (estilo "flat", acento esmeralda). Ajustes propios:
- Acento `#047857` en claro (el `#059669` sugerido no llega a 4.5:1 con texto blanco); `#34d399` en oscuro.
- Fondo marfil `#faf8f3` / grafito `#17191c`. Macros: proteína azul, carbs ámbar, grasa violeta, agua cian; siempre con etiqueta de texto, no solo color.
- Botones y campos de 44 px mínimo, números tabulares, `prefers-reduced-motion` respetado.

## Pendiente de decidir

- Agentes y skills propias de `.claude/` (MASTER_PROMPT §11.2): se crean cuando haya código del dominio correspondiente, para no escribir instrucciones sin uso. Por ahora cubren el trabajo los agentes de agent-skills (code-reviewer, security-auditor, test-engineer, accessibility-auditor).
