# Smart Fitness

PWA de nutrición + gimnasio + agenda, móvil primero. Uso personal, ampliable a varios usuarios.

## Fuente de verdad

- `docs/MASTER_PROMPT.md`: especificación completa y backlog con IDs (N-xx, G-xx, A-xx) y casos de QA (N1, G1, …). No reescribirla; las decisiones nuevas van en `docs/adr/`.
- `docs/STATUS.md`: qué funciona, qué falta, siguiente tarea. Leerlo al empezar y actualizarlo al terminar cada tarea.

## Cómo trabajar

- Responder en español y explicar en términos simples: quien lleva el proyecto está empezando.
- Una tarea vertical a la vez (`/agent-skills:build`), con prueba antes de darla por hecha. No dejar botones ficticios: lo no construido se dice como tal.
- Cálculos (nutrición, cargas, fechas) en `src/domain/` como funciones puras con tests. `null` = desconocido, nunca cero.
- Pedir confirmación antes de: crear cuentas o proyectos en servicios, usar algo de pago, publicar, o enviar datos a una IA externa.
- No escribir secretos en el repo. Variables `VITE_*` son públicas.

## Comandos

`npm run dev` · `npm test` · `npm run typecheck` · `npm run lint` · `npm run build`

## Estructura

- `src/domain/` lógica pura · `src/data/` base local (Dexie/IndexedDB) · `src/features/` pantallas · `src/components/` UI compartida · `src/lib/` utilidades.
- Diseño: tokens en `src/index.css` (ver `docs/adr/0001-stack.md`). Usar la skill `ui-ux-pro-max` para pantallas nuevas.

## Herramientas instaladas

agent-skills (spec/plan/build/test/review), ponytail (código mínimo), ui-ux-pro-max + frontend-design (diseño), playwright (probar en navegador), supabase (backend; falta conectar la cuenta).
