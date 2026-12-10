# Estado del proyecto

Última actualización: 2026-12-09

## Funciona (verificado)

### Base y nutrición

| Qué | Backlog | Evidencia |
|---|---|---|
| PWA instalable: manifest, íconos propios 192/512/maskable/apple, service worker | P1 (parcial) | `npm run build` genera `sw.js`; SW registrado en Chrome |
| Metas diarias kcal/P/C/G/agua, vigentes desde el día en que se guardan (el pasado conserva su meta) | N-02 (parcial) | `src/App.test.tsx` |
| Diario por fecha y comida: añadir, eliminar con deshacer, navegar días | N-01 (parcial) | `src/App.test.tsx` |
| Alimentos propios por 100 g; vacío = desconocido, no cero; coma decimal | N-03 (parcial), N3 | `src/domain/nutrition.test.ts` |
| Hoy: consumido / meta, restante y exceso separados, aviso de datos faltantes | N2 | pruebas unitarias y de flujo |
| Agua +250 ml | N-04 (parcial) | revisión en Chrome 390 px |
| Exportar todos los datos (nutrición y entrenamiento) a JSON | S4 (parcial) | botón en Ajustes |

### Entrenar

| Qué | Backlog | Evidencia |
|---|---|---|
| Biblioteca inicial de 24 ejercicios en español (grupo, equipo, salto mínimo de peso) + ejercicios propios | G-01 (parcial), G-02 (parcial) | `src/data/exercises.ts` |
| Rutinas: crear, editar, reordenar, series/rango de reps/descanso/RIR objetivo, eliminar | G-03 | `src/features/training/training.test.tsx` |
| Sesión activa: iniciar desde rutina o libre, añadir/quitar/reordenar ejercicios, terminar, descartar. Sobrevive al cerrar y reabrir la app | G-04, G3 (parcial) | prueba de flujo (desmontar y volver a montar la app) |
| Series: tipo (calentamiento, efectiva, drop, fallo, back-off), kg, reps, RIR. Precarga de la última sesión y de la serie anterior: marcar = 1 toque | G-05 | prueba de flujo + Chrome |
| Temporizador de descanso por marca de tiempo, +30 s, saltar, vibración al terminar (si el navegador lo permite y la app está abierta) | G-06, G5 | `src/domain/training.test.ts` |
| Historial: por sesión (duración, series, tonelaje) y por ejercicio (último y mejor peso, mejor e1RM, tabla por sesión) | G-07 (sin gráficas), G-08 (parcial), G1 | pruebas + Chrome |
| Sugerencia de doble progresión, solo con datos suficientes y explicada | G-13 (base), G4 | `src/domain/training.test.ts` |

Comandos verificados: `npm test` (12/12, repetido 5 veces sin fallos), `npm run typecheck`, `npm run lint`, `npm run build`.

## Errores encontrados y corregidos en esta sesión

- Al borrar y reescribir un peso justo cuando llegaba una actualización, la precarga volvía a llenar el campo y el número se pegaba detrás ("50" pasaba a "5050"). Ahora la precarga solo actúa cuando la serie pasa de sin dato a con dato. Además, los pesos de más de 1000 kg o más de 200 repeticiones no se aceptan.

## No funciona todavía

- Agenda y Progreso: pantallas marcadas como pendientes.
- Entrenar: gráficas semanales (G-07), calendario (G-08), récords y calculadora de discos (G-09), superseries y unilaterales (G-10), mapa muscular (G-11), perfiles por gimnasio/máquina (G-02 completo).
- Las series de máquinas distintas del mismo ejercicio se comparan juntas (falta `equipment_instance` de G-02).
- Sin cuenta ni sincronización: los datos viven solo en este navegador (usar Exportar).
- Sin catálogo de alimentos, foto, voz, texto libre ni código de barras.
- No probado en iPhone físico.

## Avisos

- `npm audit`: 4 avisos moderados en `workbox-build`/`minimatch`, usados solo al compilar (no llegan a la app).
- Git: no hay commits todavía; falta configurar nombre y correo de Git en este equipo.

## Siguiente tarea

1. **Agenda (A-01 a A-03):** vista día/semana, eventos manuales, comidas/gym/descanso planificados vs hechos, y que una sesión de gym terminada marque su bloque como hecho.
2. **Progreso:** peso corporal y medidas (N-05), gráficas de volumen por semana (G-07).
3. Conectar Supabase (el usuario debe iniciar sesión con `/mcp` → supabase): migraciones, RLS con pruebas de usuarios A/B, Auth.
4. Publicar en GitHub Pages (requiere repositorio en GitHub).
