# Toolchain (inventario de herramientas)

Última revisión: 2026-12-10. Antes de instalar algo nuevo se revisa su repositorio, licencia, scripts y hooks. Nunca se instala con autoaprobación (`-y`). Puntuaciones, permisos y decisiones: [SKILL_AUDIT](security/SKILL_AUDIT.md).

## Runtime y proyecto

| Herramienta | Versión | Notas |
|---|---|---|
| Node | 26.x | Local; la CI usa Node 22 |
| Vite / React / TypeScript | 8 / 19 / 7 | `package-lock.json` fija las versiones |
| Dexie | 4 | IndexedDB y sincronización vía `src/data/sync.ts` |
| @supabase/supabase-js | 2.120.0 (exacta) | Auth y `public.records` |
| zxing-wasm | 3.1.7 (exacta) | Lector de códigos de barras. MIT, sin scripts de instalación. Su motor se sirve con la app, no desde el CDN que trae por defecto. Se evitó la 3.1.9 por tener un día de publicada |
| Vitest + Testing Library | 5 | `npm test` |
| oxlint | — | `npm run lint` |

## Asistentes y plugins de Claude Code (alcance de usuario)

| Plugin / skill | Origen | Uso | Revisión |
|---|---|---|---|
| codex (`codex@openai-codex`) | github.com/openai/codex-plugin-cc | Revisión cruzada y delegación a Codex | Oficial OpenAI. Codex CLI 0.175.0 con sesión de ChatGPT |
| supabase | claude-plugins-official | MCP y skills de Postgres/RLS | Oficial; con sesión iniciada |
| playwright | claude-plugins-official | Navegador para revisión visual | Oficial |
| frontend-design | claude-plugins-official | Dirección visual | Oficial |
| ui-ux-pro-max | nextlevelbuilder/ui-ux-pro-max-skill | Reglas UX, paletas, gráficos | Revisado al inicio |
| emil | github.com/emilkowalski/skills | Animación, gestos, sensación nativa en móvil | MIT; solo archivos .md, sin scripts |
| ponytail, agent-skills | marketplaces revisados | Código mínimo y flujo build/test/review | — |
| impeccable (skill) | github.com/pbakaus/impeccable @ `6b31da1` | Auditoría, crítica y pulido de diseño | Apache-2.0. **Solo los .md**, copiados a `~/.claude/skills/impeccable`. No se instalaron sus hooks (SessionStart, PostToolUse en cada edición y Stop) ni sus scripts de navegador: ejecutaban código automáticamente. Por eso no funcionan los comandos que dependen de scripts (`live`) |
| web-design-guidelines | github.com/vercel-labs/agent-skills @ `5a37a63` | Auditoría de UI web | Solo SKILL.md. Al usarse descarga un archivo de guías con un commit fijo |

## Auditoría y referencias

| Herramienta | Versión | Uso |
|---|---|---|
| NVIDIA SkillSpector | 2.13.9 (`9af0123`) | Escaneo previo de toda skill, plugin o MCP. Instalado fuera del repo |
| Screenrove (MCP) | remoto | Catálogo de pantallas y movimiento, sin cuenta |
| Refcat (MCP) | remoto | Recorridos de apps reales. Pendiente de inicio de sesión del dueño |
| `scripts/capture.mjs` | propio | Captura las 13 pantallas con datos inventados y falla si una ruta no existe |

## Descartadas o pendientes

- **taste-skill:** opcional; orientada a landings. No se instala salvo que aporte algo concreto.
- **Google Stitch:** opcional. Requiere la cuenta de administración de Google; se evaluará en la fase de diseño.
- **Mobbin y Refero MCP:** de pago para MCP. No se contratan.
- **Chrome DevTools MCP:** solo si hace falta depurar algo concreto.
- **Skills de pantalla→código (screenshot-to-code y similares):** comunitarias y sin auditar. No instaladas.
