# Estado del proyecto

Última actualización: 2026-12-09

## Funciona (verificado)

### Base y nutrición

| Qué | Backlog | Evidencia |
|---|---|---|
| PWA instalable: manifest, íconos propios 192/512/maskable/apple, service worker. Aviso «Hay una versión nueva» con botón Actualizar | P1 (parcial) | `npm run build` genera `sw.js`; banner probado en Chrome |
| Metas diarias kcal/P/C/G/agua, vigentes desde el día en que se guardan (el pasado conserva su meta) | N-02 | `src/App.test.tsx` |
| Estimación opcional de metas (Mifflin–St Jeor × actividad, proteína 1,4–2,0 g/kg): solo propone, el usuario decide | N-02 | `src/domain/nutrition.test.ts`, `src/features/nutrition.test.tsx` |
| Diario por fecha y comida: añadir, editar gramos, eliminar con deshacer, navegar días, «Copiar de ayer» | N-01 | pruebas de flujo |
| Alimentos propios por 100 g o por porción; vacío = desconocido, no cero; coma decimal; recientes primero | N-03 (parcial), N3 | `src/domain/nutrition.test.ts` |
| Recetas: ingredientes, peso final cocido, porciones; si a un ingrediente le falta un dato, la receta lo marca como desconocido | N-03, N6 | `src/features/nutrition.test.tsx` |
| Hoy: consumido / meta, restante y exceso separados, aviso de datos faltantes, «Lo siguiente» de la agenda | N2 | pruebas unitarias y de flujo |
| Agua +250 ml | N-04 (parcial) | Chrome 390 px |
| Exportar todos los datos a JSON | S4 (parcial) | botón en Ajustes |

### Entrenar

| Qué | Backlog | Evidencia |
|---|---|---|
| Biblioteca de 24 ejercicios en español + ejercicios propios | G-01, G-02 (parcial) | `src/data/exercises.ts` |
| Rutinas: crear, editar, reordenar, series/reps/descanso/RIR, eliminar | G-03 | `src/features/training/training.test.tsx` |
| Sesión activa que sobrevive al cerrar la app; añadir/quitar/reordenar ejercicios | G-04, G3 | prueba de flujo |
| Series por tipo, kg, reps, RIR; precarga de la última sesión (1 toque) | G-05 | prueba + Chrome |
| Temporizador de descanso por marca de tiempo, +30 s, saltar, vibración | G-06, G5 | `src/domain/training.test.ts` |
| Historial por sesión y por ejercicio (último, mejor, e1RM) y récords por repeticiones | G-07, G-08 (parcial), G-09 (parcial), G1 | pruebas + Chrome |
| Discos por lado para ejercicios con barra (barra de 20 kg) | G-09 | `src/domain/training.test.ts` |
| Sugerencia de doble progresión, solo con datos suficientes | G-13 (base), G4 | `src/domain/training.test.ts` |

### Agenda

| Qué | Backlog | Evidencia |
|---|---|---|
| Vista semanal y diaria; eventos de gym, comida, descanso y otros; repetición por días de la semana con fecha de fin | A-01, A-02 | `src/features/agenda/agenda.test.tsx` |
| Estado derivado: una sesión terminada marca el gym como hecho; una comida registrada marca la comida | A-03 | prueba de flujo |
| Aviso de choques de horario, +30 min, omitir, deshacer, editar solo ese día | A-03 | prueba + Chrome |
| Buscar huecos libres en el día | A-05 (parcial) | `src/domain/schedule.test.ts` |
| Exportar a calendario (.ics) | A-04 (solo exportar) | `src/lib/ics.test.ts` |

### Progreso

| Qué | Backlog | Evidencia |
|---|---|---|
| Peso corporal y cintura con media móvil de 7 días; gráfica y vista de tabla | N-05 | `src/features/progress.test.tsx` |
| Promedios de nutrición de 7 días (solo días con registros) | N-05 | `src/domain/progress.test.ts` |
| Tonelaje por semana (8 semanas), series por grupo muscular, mapa de asistencia de 12 semanas | G-07, G-11 (sin mapa corporal) | pruebas + Chrome |

Comandos verificados: `npm test` (32/32), `npm run typecheck`, `npm run lint`, `npm run build`. Revisado en Chrome a 390 px, modo claro y oscuro, sin desbordes horizontales.

## No funciona todavía

- Sin cuenta ni sincronización: los datos viven solo en este navegador (usar Exportar). Supabase falta conectarlo.
- No publicada: el flujo de GitHub Actions (`.github/workflows/ci.yml`) está listo pero no hay repositorio en GitHub.
- Entrenar: superseries y unilaterales (G-10), mapa corporal (G-11), perfiles por gimnasio/máquina (G-02 completo), barra distinta de 20 kg.
- Agenda: importar .ics (A-04), recordatorios/notificaciones.
- Nutrición: catálogo de alimentos, foto, voz, texto libre, código de barras.
- No probado en iPhone físico.

## Avisos

- `npm audit`: 4 avisos moderados en `workbox-build`/`minimatch`, usados solo al compilar (no llegan a la app).
- Git: commits locales con la cuenta `aloues` (correo noreply de GitHub). Nada se ha subido.

## Siguiente tarea

1. Crear el repositorio en GitHub y publicar en Pages (requiere decisión del usuario).
2. Conectar Supabase (el usuario debe iniciar sesión con `/mcp` → supabase): migraciones, RLS con pruebas de usuarios A/B, Auth, sincronización.
3. Superseries y unilaterales (G-10); importar .ics (A-04).
