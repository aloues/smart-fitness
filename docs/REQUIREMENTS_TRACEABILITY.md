# Matriz de requisitos

> Generado con `node scripts/requirements.mjs` desde `docs/requirements.json`. No editar a mano.

Los IDs llevan su versión porque se repiten: `V2-N-01` es el catálogo funcional, `V2-N1` un caso de prueba y `V3-N1` un bloque de V3. «En desarrollo» significa que una parte funciona; la columna «Falta» dice qué no.

| Área | no iniciado | existente por verificar | en desarrollo | verificado local | verificado integrado | bloqueado | futuro nativo aprobado | Total |
|---|--:|--:|--:|--:|--:|--:|--:|--:|
| Nutrición | 2 | 0 | 17 | 0 | 0 | 0 | 0 | 19 |
| Progreso | 0 | 0 | 7 | 2 | 0 | 0 | 0 | 9 |
| Coach | 1 | 0 | 4 | 0 | 0 | 0 | 0 | 5 |
| Entrenar | 3 | 0 | 27 | 1 | 0 | 0 | 0 | 31 |
| Agenda | 1 | 0 | 8 | 3 | 0 | 2 | 0 | 14 |
| Avisos | 1 | 0 | 2 | 0 | 0 | 0 | 0 | 3 |
| QA | 3 | 4 | 14 | 10 | 0 | 1 | 0 | 32 |
| Hoy | 0 | 0 | 2 | 0 | 0 | 0 | 0 | 2 |
| Cuenta | 1 | 0 | 3 | 0 | 0 | 2 | 0 | 6 |
| Datos | 0 | 0 | 2 | 1 | 0 | 0 | 0 | 3 |
| Seguridad | 0 | 1 | 2 | 1 | 0 | 0 | 0 | 4 |
| Diseño | 0 | 0 | 2 | 0 | 0 | 0 | 0 | 2 |
| Legal | 0 | 0 | 3 | 1 | 0 | 0 | 0 | 4 |
| **Total** | 12 | 5 | 93 | 19 | 0 | 5 | 0 | 134 |

## Nutrición

| ID | Requisito | Estado | Código | Prueba | Falta | Depende de | Relacionado |
|---|---|---|---|---|---|---|---|
| V2-N-01 | Diario con comidas personalizadas, hora real/planificada, notas, CRUD, copiar ayer, repetir favoritos y porciones editables. | en desarrollo | src/features/Nutrition.tsx, src/features/DayLine.tsx, src/domain/day.ts, src/data/favorites.ts, src/components/Favorite.tsx | App.test.tsx, nutrition.test.tsx, day.test.ts, favorites.test.tsx | hora planificada, notas | — | V3-N1 |
| V2-N-02 | Metas kcal/P/C/G en gramos, porcentajes o manual; barras de progreso y valores restantes; distintas metas días de descanso/entreno, snapshots diarios. | en desarrollo | src/features/Settings.tsx, src/domain/plan.ts, src/data/agenda.ts | plan.test.ts, onboarding.test.tsx, src/features/premium.test.tsx | metas en %; guardar la meta de cada día (si cambia la agenda, se reparte otra vez la semana) | — | V3-N4 |
| V2-N-03 | Búsqueda de alimentos, catálogo propio, por 100g, porción, unidades, crudo/cocido, fuente y fecha. Alimento personalizado con etiqueta manual. | en desarrollo | src/features/AddFood.tsx, src/features/FoodForm.tsx | nutrition.test.ts, barcode.test.tsx | catálogo oficial, marca crudo/cocido, filtro por fuente | — | V3-N2 |
| V2-N-04 | Agua en ml con botones rápidos, vaso personalizado, historial, meta manual y recordatorios ajustables. | en desarrollo | src/features/Today.tsx | App.test.tsx | vaso personalizado, historial, recordatorios | — | V3-7 |
| V2-N-06 | Foto cámara/galería, múltiples imágenes opcionales, compresión, previsualización y análisis multimodal con revisión humana. No asumir peso real de una foto. | en desarrollo | src/features/AiMeal.tsx, supabase/functions/analyze-meal | aiMeal.test.ts, aiMeal.test.tsx | revisar con fotos reales la precisión; varias imágenes | — | V3-N1 |
| V2-N-07 | Texto libre en español peruano: cantidades, porciones, marcas, preparaciones y unidades; clarificación y búsqueda de coincidencias. | en desarrollo | src/features/AiMeal.tsx | aiMeal.test.ts, aiMeal.test.tsx | analizador local sin IA; aclarar dudas | — | V3-N1 |
| V2-N-08 | Voz: dictado del teclado o Web Speech cuando disponible; MediaRecorder + transcripción opcional con consentimiento, edición del texto antes de confirmar; fallback manual. | en desarrollo | src/features/AiMeal.tsx | — | hoy solo dictado del teclado; falta grabación con permiso | — | V3-N1 |
| V2-N-09 | Código de barras EAN/UPC, cámara con librería fallback (ZXing u otra compatible), buscar producto, confirmar etiqueta; ingreso manual si no detecta. | en desarrollo | src/features/BarcodeScan.tsx, src/lib/readBarcode.ts, src/data/products.ts, src/domain/barcode.ts | domain/barcode.test.ts, features/barcode.test.tsx, e2e/smoke.spec.ts | probar con la cámara de un iPhone físico y con productos peruanos | iPhone físico | V3-N1 |
| V2-N-10 | OCR/IA de etiqueta, por 100 g/ml vs porción, número de porciones, decimal coma, valores desconocidos, comprobar consistencia y editable. | en desarrollo | src/features/FoodForm.tsx, src/data/ai.ts, supabase/functions/analyze-meal | barcode.test.tsx, aiMeal.test.ts, aiMeal.test.tsx | publicar la función y probar con etiquetas reales | Permiso del dueño para publicar | V3-N1 |
| V2-N-11 | Recetas caseras con ingredientes, peso final cocinado, rendimiento, raciones y duplicación/versionado. Importar receta URL solo con permiso/fuente compatible y revisar datos. | en desarrollo | src/features/RecipeForm.tsx | nutrition.test.tsx | duplicar y versionar; importar por URL | — | V3-N2 |
| V2-N-12 | Planificador diario/semanal según macros restantes, preferencias, presupuesto en PEN, ingredientes disponibles, alergias, tiempo de cocinar y horarios. Sustituir comidas sin alterar registros anteriores. | en desarrollo | src/features/Plan.tsx, src/domain/plan.ts | plan.test.ts | presupuesto en PEN, ingredientes disponibles, tiempo de cocinar | — | V3-N3 |
| V2-N-13 | Lista de compras consolidada por unidades compatibles, despensa opcional, marcar comprado, meal prep, sobras y raciones. | en desarrollo | src/features/Plan.tsx, src/domain/plan.ts, src/data/foodCatalog.ts | plan.test.ts | despensa, sobras y raciones | — | V3-N3 |
| V2-N-14 | Fibra, azúcar, saturadas, sodio, vitaminas y minerales cuando hay fuente. Indicador de cobertura de datos; nulo ≠ cero. | en desarrollo | src/domain/nutrition.ts, src/features/Nutrition.tsx | domain/barcode.test.ts | vitaminas y minerales; hoy fibra, azúcares, saturadas y sodio con su cobertura | — | V3-N3 |
| V2-N-18 | Ayuno opcional solo para adultos elegibles, deshabilitado por defecto; no recomendar a menores o si hay contraindicaciones. Suplementos como registro opcional, no prescripción. | no iniciado | — | — | ayuno opcional apagado por defecto; suplementos como registro | — | — |
| V2-N-19 | Comidas compartidas y planes por persona con porciones independientes, solo con consentimiento y permisos separados. | no iniciado | — | — | comidas compartidas con permiso | Requiere dos cuentas reales | — |
| V3-N1 | Registrar por foto, texto, audio, código y etiqueta en 3–4 pasos | en desarrollo | src/features/AiMeal.tsx, src/features/AddFood.tsx | aiMeal.test.ts, aiMeal.test.tsx | grabar audio; publicar la lectura de etiqueta | — | V2-N-06..10 |
| V3-N2 | Catálogo con fuentes, favoritos y desconocidos como null | en desarrollo | src/data/foodCatalog.ts, src/data/favorites.ts | plan.test.ts | USDA, platos peruanos con fuente | Permiso de reutilización del INS | V2-N-03 |
| V3-N3 | Plan de comidas dinámico separado de lo consumido | en desarrollo | src/features/Plan.tsx | plan.test.ts | despensa y sobras | — | V2-N-12, V2-N-13 |
| V4-NUT-1 | Nutrición completa | en desarrollo | src/features/Nutrition.tsx | nutrition.test.tsx | ver V3-N1 a V3-N4 | — | V3-N1, V3-N2, V3-N3 |

## Progreso

| ID | Requisito | Estado | Código | Prueba | Falta | Depende de | Relacionado |
|---|---|---|---|---|---|---|---|
| V2-N-05 | Peso, medidas y objetivos editables; gráfico histórico y tendencia con datos suficientes. | verificado local | src/features/Progress.tsx | progress.test.tsx | más medidas que peso y cintura | — | V4-PROG-1 |
| V2-N-17 | Informes día/semana/mes: promedio kcal/macros, consistencia y días incompletos, tendencias y exportación CSV/JSON. | en desarrollo | src/domain/progress.ts, src/components/WeekMacros.tsx | progress.test.ts, progress.test.tsx | vista de mes, consistencia, CSV | — | V4-PROG-1 |
| V2-G-12 | Heatmap de calendario con selector: asistencia, duración, volumen normalizado, esfuerzo medio, session-RPE load. Leyenda y opción accesible tabla. | en desarrollo | src/features/Progress.tsx | progress.test.ts | selector de métrica: duración, volumen, esfuerzo, carga de sesión | — | V3-G6 |
| V2-G-17 | Reportes: frecuencia, duración, sets efectivos, tonelaje por ejercicio, e1RM, consistencia, distribución, mesociclo y cumplimiento. | en desarrollo | src/features/Progress.tsx | progress.test.ts | mesociclo, reporte exportable | — | V3-G7 |
| V2-G-19 | Fotos privadas de progreso, medidas, ejercicios personalizados con video, widgets nativos/watch solo vía futura app nativa. | en desarrollo | src/features/Photos.tsx | photos.test.tsx, smoke.spec.ts | probar en iPhone; widgets y reloj solo con app nativa (no aprobada) | — | V4-PROG-3 |
| V2-A-09 | Reporte de rutina diaria/semana, cumplido vs plan, tiempo por categoría, hábitos, sugerencias de organización. | en desarrollo | src/domain/progress.ts, src/features/Progress.tsx | progress.test.ts, src/features/premium.test.tsx | hábitos y sugerencias de organización | — | — |
| V4-ENT-8 | Mapas de calor separados por métrica | en desarrollo | src/features/Progress.tsx | progress.test.ts | duración, esfuerzo y volumen por separado | — | V2-G-12 |
| V4-PROG-1 | Analítica clara y tendencias | en desarrollo | src/features/Progress.tsx | progress.test.tsx | ventanas de tiempo, fuerza | — | V2-N-05, V2-N-17 |
| V4-PROG-3 | Fotos de progreso opcionales | verificado local | src/features/Photos.tsx | photos.test.tsx, smoke.spec.ts | probar en iPhone | — | V2-G-19 |

## Coach

| ID | Requisito | Estado | Código | Prueba | Falta | Depende de | Relacionado |
|---|---|---|---|---|---|---|---|
| V2-N-15 | Coach nutricional: sugerencias para completar macros, porciones y recetas alternativas; si no alcanza objetivo, sugerir opciones sin forzar restricción. | en desarrollo | src/features/Plan.tsx, src/domain/day.ts | plan.test.ts, day.test.ts | hoy sugiere proteína según lo que resta y el historial; faltan los demás macros y recetas | — | V3-9 |
| V2-N-16 | Check-in semanal con tendencia de peso, registro energético, objetivo, energía/hambre voluntarias. Proponer ajuste conservador de metas, no cambiar automáticamente. | en desarrollo | src/features/Progress.tsx, src/domain/checkin.ts | checkin.test.ts | preguntas voluntarias de energía y hambre | — | V3-N4 |
| V3-N4 | Coach adaptativo con propuestas explicadas | en desarrollo | src/domain/checkin.ts, src/features/Progress.tsx | checkin.test.ts, src/features/premium.test.tsx | que la revisión semanal use el gasto real para el tamaño del ajuste; probar con datos reales | — | V2-N-16 |
| V3-9 | Smart Coach transversal | no iniciado | — | — | motor de reglas con aceptar, editar, ignorar y por qué | — | V4-PROG-2 |
| V4-PROG-2 | Sugerencias explicables y editables | en desarrollo | src/features/Progress.tsx, src/domain/checkin.ts | checkin.test.ts | sugerencias de entrenamiento y de agenda explicadas igual | — | V3-9 |

## Entrenar

| ID | Requisito | Estado | Código | Prueba | Falta | Depende de | Relacionado |
|---|---|---|---|---|---|---|---|
| V2-G-01 | Biblioteca de ejercicios en español, sinónimos, grupo muscular primario/secundario, patrón, máquina/equipo, tipo, instrucciones, foto/video licenciado opcional. | en desarrollo | src/data/exercises.ts, src/data/howto.ts, src/components/ExerciseArt.tsx, src/features/training/ExerciseFinder.tsx | exercises.test.tsx | patrón de movimiento y tipo; los visuales son dibujos CC BY-SA, no fotos | Licencia de imágenes | V3-G1 |
| V2-G-02 | Ejercicios propios y perfiles por gimnasio: máquina específica, marca/modelo opcional, unidad, peso por placa/incremento, polea, ajustes asiento, notas, foto privada opcional. | en desarrollo | src/features/training/Exercises.tsx | training.test.tsx | perfiles de gimnasio y máquina | — | V3-G1 |
| V2-G-03 | Crear y editar rutinas, días, orden, series/reps/rangos, carga, descanso, notas; duplicar plantilla. | verificado local | src/features/training/RoutineEdit.tsx, src/features/training/NoteField.tsx | training.test.tsx | — | — | V3-G2 |
| V2-G-04 | Sesión activa: iniciar, pausar, guardar estado, añadir/quitar/reordenar ejercicios, sustituir por equipo disponible, cancelar, finalizar. | en desarrollo | src/features/training/Session.tsx | training.test.tsx | pausar sesión; filtrar el cambio de ejercicio por equipo disponible | — | V3-G4 |
| V2-G-05 | Series: calentamiento, efectiva, dropset, fallo voluntario, backoff; peso, repeticiones, tiempo/distancia si aplica, completada, RIR/RPE opcional. Mostrar última serie equivalente. | en desarrollo | src/features/training/Session.tsx | training.test.tsx | tiempo y distancia | — | V3-G4 |
| V2-G-06 | Temporizador de descanso por ejercicio/serie, pausa y añadir tiempo; timestamp persistente y aviso foreground. | en desarrollo | src/features/training/Session.tsx, src/domain/training.ts, src/lib/bell.ts | domain/training.test.ts, lib/lib.test.ts | probar el aviso con la app cerrada en un iPhone físico | Secreto VAPID_KEYS + iPhone físico | V3-G5 |
| V2-G-07 | Historial por ejercicio/máquina y fecha: último peso, mejor peso, mejores reps, volumen, notas; gráficas semanales. | en desarrollo | src/features/training/Exercises.tsx | domain/training.test.ts, training.test.tsx | historial por máquina | — | V3-G7 |
| V2-G-08 | Calendario de sesiones realizadas y planificadas, duración, series y asistencia; días de descanso visibles. | en desarrollo | src/features/Progress.tsx, src/features/agenda/Agenda.tsx | progress.test.ts | calendario con planificado y descanso juntos | — | V4-ENT-9 |
| V2-G-09 | Récords personales por repeticiones/carga/volumen, e1RM estimado, calculadora de discos y calentamiento por incrementos de máquina. | en desarrollo | src/domain/training.ts | domain/training.test.ts, src/features/premium.test.tsx | récord de volumen | — | V3-G7 |
| V2-G-10 | Superseries/circuitos, ejercicio unilateral, peso corporal, asistencia, carga extra y cardio con semántica propia. | en desarrollo | src/domain/training.ts, src/data/training.ts, src/features/training/Session.tsx | domain/training.test.ts, training.test.tsx | cardio con tiempo y distancia; sumar el peso corporal | — | V3-G2 |
| V2-G-11 | Mapa muscular SVG frontal/posterior, series efectivas y distribución por grupo; rangos semana/mes. Licencia de anatomía verificada o dibujo original. | en desarrollo | src/components/BodyMap.tsx, src/domain/progress.ts | progress.test.ts | objetivo de series por músculo | — | V3-G6 |
| V2-G-13 | Sobrecarga progresiva por ejercicio: doble progresión, lineal, total de reps; sugerencias explicables con incrementos físicos, RIR y historial. | en desarrollo | src/domain/training.ts | domain/training.test.ts | progresión lineal y por total de reps | — | V3-G7 |
| V2-G-14 | Generador de rutina: full body, upper/lower, push/pull/legs y personalizada; experiencia, días, duración, equipamiento, objetivos y restricciones; edición manual. | en desarrollo | src/data/programs.ts, src/features/training/Program.tsx, src/domain/generator.ts, src/features/training/Generate.tsx | program.test.tsx, generator.test.ts, generate.test.tsx | restricciones (evitar un ejercicio o una zona) y reparto elegido a mano | — | V3-G2 |
| V2-G-15 | Mesociclos, microciclos, semanas de descarga manuales/propuestas; versionar rutinas, objetivos de volumen y check-in. | en desarrollo | src/domain/progress.ts, src/domain/training.ts, src/features/training/Training.tsx | progress.test.ts, training.test.ts, src/features/premium.test.tsx | mesociclos y versiones de rutina; la semana suave ya se propone | — | V3-G2 |
| V2-G-16 | Recuperación orientativa por grupo: último estímulo, series, RPE/RIR, sueño y dolor muscular voluntarios. No indicar recuperación fisiológica exacta ni riesgo médico. | en desarrollo | src/domain/progress.ts, src/features/Progress.tsx, src/features/training/Training.tsx | progress.test.ts, src/features/premium.test.tsx | sueño y dolor muscular voluntarios, y usar la reserva (RIR) | — | V3-G6 |
| V2-G-18 | Importar CSV de Hevy/Strong/otros cuando el usuario exporte sus datos legalmente; mapeo asistido, dry-run, dedup, backup. Exportar CSV/JSON. | en desarrollo | src/domain/workoutCsv.ts, src/data/importWorkouts.ts, src/features/training/ImportWorkouts.tsx | workoutCsv.test.ts, generate.test.tsx | probar con un archivo real de cada app; ejercicios de tiempo o distancia; exportar CSV | — | V3-G7 |
| V3-G1 | Biblioteca ampliada y perfiles de gimnasio | en desarrollo | src/data/exercises.ts | training.test.tsx | gimnasios y máquinas | — | V2-G-01, V2-G-02 |
| V3-G2 | Rutinas y programas | en desarrollo | src/data/exercises.ts | training.test.tsx | programas por semanas, circuitos, instantánea del plan | — | V2-G-03, V2-G-10, V2-G-14, V2-G-15 |
| V3-G3 | Motor de tiempo: 30–120 min, descansos reales, ETA | en desarrollo | src/domain/training.ts | domain/training.test.ts | ajustar a mitad de sesión | — | V4-ENT-4 |
| V3-G4 | Sesión activa completa con mini-player | en desarrollo | src/features/training/Session.tsx | training.test.tsx | pausa, ETA, resumen final, sustituir | Decisión visual | V2-G-04, V2-G-05 |
| V3-G5 | Descanso: pausa, ±30, saltar, 180 s por defecto editable | en desarrollo | src/domain/training.ts, src/lib/bell.ts | domain/training.test.ts, lib/lib.test.ts | probar el aviso con la app cerrada en un iPhone físico | Secreto VAPID_KEYS + iPhone físico | V2-G-06 |
| V3-G6 | Inteligencia muscular | en desarrollo | src/components/BodyMap.tsx, src/domain/progress.ts | progress.test.ts | objetivo por músculo, recuperación orientativa | — | V2-G-11, V2-G-12, V2-G-16 |
| V3-G7 | Progresión y reportes | en desarrollo | src/domain/training.ts | domain/training.test.ts | 7/30/90 días, exportar CSV, historial editable | — | V2-G-13, V2-G-17, V2-G-18 |
| V4-ENT-1 | Biblioteca visual licenciada | en desarrollo | src/data/exercises.ts | — | biblioteca visual con licencia, alternativas, favoritos | — | V3-G1 |
| V4-ENT-2 | Gimnasios y equipos | no iniciado | — | — | gimnasios y configuración por máquina | — | V2-G-02 |
| V4-ENT-3 | Planes y splits | en desarrollo | src/domain/generator.ts, src/features/training/Generate.tsx | generator.test.ts, generate.test.tsx | planes por semanas con progresión | — | V2-G-14 |
| V4-ENT-4 | Sesiones de 120 min y descansos de 180 s como preferencias | en desarrollo | src/domain/training.ts | domain/training.test.ts | avisar si la rutina pasa del tiempo disponible | — | V3-G3 |
| V4-ENT-5 | Entrenamiento en vivo completo | en desarrollo | src/features/training/Session.tsx | training.test.tsx | superseries, unilateral, cardio, asistencia | — | V3-G4, V3-G5 |
| V4-ENT-6 | Comparar solo cargas compatibles | en desarrollo | src/data/training.ts | — | clave por máquina | — | V2-G2 |
| V4-ENT-7 | Mapa frontal y posterior interactivo | no iniciado | — | — | mapa interactivo | — | V2-G-11 |
| V4-ENT-9 | Planificado contra realizado | no iniciado | — | — | volumen planificado contra realizado | — | V2-G-08 |

## Agenda

| ID | Requisito | Estado | Código | Prueba | Falta | Depende de | Relacionado |
|---|---|---|---|---|---|---|---|
| V2-A-01 | Agenda local día/semana/mes, eventos manuales, recurrencia, comidas/agua/gym/descanso/trabajo y notas. | en desarrollo | src/features/agenda/Agenda.tsx | agenda.test.tsx | notas | — | V3-A4 |
| V2-A-02 | Disponibilidad, horario sueño, ventanas de comida, duración de entreno, buffer de desplazamiento, días no disponibles. | en desarrollo | src/features/agenda/EventForm.tsx | agenda.test.tsx | horario de sueño, ventanas de comida, traslados | — | V3-A4 |
| V2-A-03 | Bloques planificados vs ejecutados; completar/omitir/posponer y reflejar registro relacionado. | verificado local | src/domain/schedule.ts | agenda.test.tsx, schedule.test.ts | — | — | V3-A4 |
| V2-A-04 | Import/export ICS validado, recurrence/exceptions, todo el día, timezone, preview y dedup. Export de eventos propios; no incluir info sensible por defecto. | verificado local | src/lib/ics.ts, src/features/agenda/ImportIcs.tsx | ics.test.ts | probar con un archivo real de Google y Outlook | — | V3-A4 |
| V2-A-06 | Google Calendar OAuth, comenzar read-only free/busy, luego importar metadata mínima y calendario dedicado opcional para escritura explícita. | en desarrollo | src/data/gcal.ts, src/features/agenda/GoogleCalendar.tsx | gcal.test.ts, scripts/nube.mjs | leer disponibilidad; hoy solo envía la agenda a un calendario aparte | El dueño habilita Google Calendar API y el permiso calendar.app.created | V3-A1, V3-A2, V3-A3 |
| V2-A-07 | Planner de huecos: conflictos, buffer, prioridades, evitar horas de silencio y proponer alternativas; confirmar antes de mover nada. | en desarrollo | src/domain/schedule.ts | schedule.test.ts | prioridades, margen, horas de silencio | — | V3-A4 |
| V2-A-08 | Replanificar ante reunión/gym cerrado, proponer entreno más corto y comidas ajustadas sin alterar pasado ni compensaciones extremas. | no iniciado | — | — | replanificar con vista antes/después | — | V3-A4 |
| V2-A-10 | Outlook/Apple Calendar mediante conectores oficiales si son viables; no prometer acceso directo a EventKit/HealthKit desde PWA. | en desarrollo | src/data/feed.ts, supabase/functions/calendar, src/features/agenda/Subscribe.tsx | ics.test.ts, scripts/rls.mjs, scripts/nube.mjs | probar la suscripción en Google, Apple y Outlook reales | — | — |
| V3-A2 | Google Calendar con permisos mínimos | en desarrollo | src/data/gcal.ts, src/features/agenda/GoogleCalendar.tsx | gcal.test.ts, scripts/nube.mjs | leer disponibilidad; probar con Google real | El dueño habilita Google Calendar API y el permiso calendar.app.created | V2-A-06 |
| V3-A3 | OAuth offline en el servidor | bloqueado | — | — | tokens cifrados solo en servidor | Proyecto de Google Cloud del dueño | V2-A-06 |
| V3-A4 | Agenda tipo línea de tiempo con huecos | en desarrollo | src/features/agenda/Agenda.tsx | agenda.test.tsx | arrastrar, traslados, replanificar | — | V2-A-01..08 |
| V4-AGE-1 | Acceso Google y Calendar como permisos separados | bloqueado | — | — | Google | Proyecto de Google Cloud del dueño | V3-A1, V3-A2 |
| V4-AGE-2 | Importar y exportar .ics | verificado local | src/lib/ics.ts, src/features/agenda/ImportIcs.tsx | ics.test.ts | — | — | V2-A-04 |
| V4-AGE-3 | Huecos con traslados y reprogramación confirmada | en desarrollo | src/domain/schedule.ts | schedule.test.ts | traslados, reprogramación | — | V2-A-07 |

## Avisos

| ID | Requisito | Estado | Código | Prueba | Falta | Depende de | Relacionado |
|---|---|---|---|---|---|---|---|
| V2-A-05 | Notificaciones Web Push opt-in; agua, merienda, comida, gym, pesaje y check-in semanal, configurables individualmente. | en desarrollo | src/domain/reminders.ts, src/data/push.ts, src/features/PushCard.tsx, supabase/functions/send-push | reminders.test.ts, scripts/rls.mjs, scripts/nube.mjs | aviso de revisión semanal; probar en iPhone físico | Secreto VAPID_KEYS + iPhone físico | V3-7 |
| V3-7 | Centro de avisos, hidratación y hábitos | en desarrollo | src/domain/reminders.ts, src/data/push.ts, src/features/PushCard.tsx, supabase/functions/send-push | reminders.test.ts, scripts/rls.mjs, scripts/nube.mjs | hábitos; registro de entregas; probar en iPhone físico | Secreto VAPID_KEYS + iPhone físico | V2-A-05 |
| V4-AGE-4 | Notificaciones con horas de silencio y posponer | no iniciado | — | — | todo | VAPID + iPhone | V3-7 |

## QA

| ID | Requisito | Estado | Código | Prueba | Falta | Depende de | Relacionado |
|---|---|---|---|---|---|---|---|
| V2-N1 | Registrar 150g de alimento ficticio de 100 kcal/100g ⇒ 150 kcal; editar a 200g ⇒ 200 kcal; totales coherentes. | verificado local | src/domain/nutrition.ts | nutrition.test.ts | — | — | V2-N-01 |
| V2-N2 | Meta 140g proteína, consumido 105 ⇒ 35 restante; consumido 150 ⇒ 10 exceso y restante 0. | verificado local | src/domain/nutrition.ts | nutrition.test.ts | — | — | V2-N-02 |
| V2-N3 | Nutriente faltante se muestra desconocido, no cero; crudo/cocido no se mezclan. | verificado local | src/domain/nutrition.ts, src/domain/progress.ts | nutrition.test.ts, progress.test.ts | marca crudo/cocido | — | V2-N-03 |
| V2-N4 | Foto/voz/texto genera candidatos, no registra hasta confirmación; corregir porción actualiza cálculos. | verificado local | src/features/AiMeal.tsx, src/features/AddFood.tsx | aiMeal.test.tsx | repetir en iPhone con cámara real | — | V2-N-06 |
| V2-N5 | IA deshabilitada, 429, timeout, permiso cámara/micrófono denegado ⇒ búsqueda/entrada manual funcional. | existente por verificar | src/features/AiMeal.tsx | — | prueba de 429, tiempo agotado y permiso denegado | — | V2-N-06 |
| V2-N6 | Receta con rendimiento 4 porciones, 800 kcal totales ⇒ 200 por porción; cambio de receta no altera log anterior. | verificado local | src/features/RecipeForm.tsx | nutrition.test.tsx | — | — | V2-N-11 |
| V2-G1 | Iniciar rutina, log 3×10×50 kg ⇒ 1500 kg de tonelaje externo para ejercicio válido; warmups separados. | verificado local | src/domain/training.ts | domain/training.test.ts | — | — | V2-G-05 |
| V2-G2 | Misma máquina semana 1 50 kg, semana 2 55 kg ⇒ gráfica y diferencia correcta; distinta máquina no se fusiona. | en desarrollo | src/domain/training.ts | — | distinguir máquinas | — | V2-G-07 |
| V2-G3 | Sesión offline persiste al recargar; reconectar sin duplicar series. | en desarrollo | src/data/sync.ts | training.test.tsx, sync.test.ts | reconexión con la nube real | Cuenta real del dueño | V2-G-04 |
| V2-G4 | RIR vacío no genera recomendación falsa; regla doble progresión solo si satisface condiciones. | verificado local | src/domain/training.ts | domain/training.test.ts | — | — | V2-G-13 |
| V2-G5 | Temporizador al suspender y volver calcula tiempo restante desde timestamp; sin prometer sonido en background. | verificado local | src/domain/training.ts | domain/training.test.ts | — | — | V2-G-06 |
| V2-A1 | Evento externo 18:00–19:00, gym 60 min propuesto a 18:30 ⇒ conflicto; alternativa válida con buffer y confirmación. | en desarrollo | src/domain/schedule.ts | schedule.test.ts | eventos externos | — | V2-A-07 |
| V2-A2 | Merienda completada antes de hora ⇒ recordatorio pendiente cancelado; snooze único; quiet hours respetadas. | en desarrollo | src/domain/reminders.ts, src/data/push.ts, src/features/PushCard.tsx, supabase/functions/send-push | reminders.test.ts | posponer un aviso | — | V2-A-05 |
| V2-A3 | OAuth revocado y calendario caído ⇒ agenda local sigue funcionando y UI informa. | no iniciado | — | — | Google | Proyecto de Google Cloud | V2-A-06 |
| V2-A4 | ICS import twice ⇒ no duplicados; timezone, all-day y recurrencias correctas. | verificado local | src/lib/ics.ts, src/features/agenda/ImportIcs.tsx | ics.test.ts | — | — | V2-A-04 |
| V2-S1 | Usuarios A/B y anon: no pueden leer/escribir datos privados ajenos ni archivos; no FK cruzada. | existente por verificar | supabase/migrations | — | probar con cuentas A y B | Permiso del dueño y entorno de prueba | V4-CTA-3 |
| V2-S2 | Git scan y dist bundle: no secrets; private media signed URL expira; logs redacted. | existente por verificar | — | — | escaneo de secretos automático en la CI | — | — |
| V2-S3 | Prompt injection en texto/OCR no ejecuta instrucciones ni acciones; propuesta requiere confirmación. | existente por verificar | src/domain/aiMeal.ts | aiMeal.test.ts | prueba con textos maliciosos contra la función real | GEMINI_API_KEY | V2-N-06 |
| V2-S4 | Export y delete de usuario autenticado, sin datos ajenos; demo claramente distinguido. | en desarrollo | src/features/Settings.tsx, src/features/Account.tsx, src/data/backup.ts, supabase/migrations/20261211210000_consents.sql | backup.test.ts, account.test.tsx | aplicar la migración y probar el borrado en la nube real | Permiso del dueño | V4-CTA-4 |
| V2-P1 | Pages subruta, reload deep link, install manifest/icons, offline shell, update sin perder gym. | en desarrollo | vite.config.ts | e2e/smoke.spec.ts | actualizar sin perder una sesión activa | — | V4-CTA-8 |
| V2-P2 | 320/390/430/768/1440 px; sin scroll horizontal, labels y navegación teclado/reader; contraste accesible. | en desarrollo | e2e/ | e2e/smoke.spec.ts | lector de pantalla y contraste automáticos | — | — |
| V2-P3 | Web Push validado en iPhone físico instalado y cerrado cuando el usuario tenga acceso; indicar pendiente de prueba si no. | bloqueado | — | — | probarlo; el envío ya está instalado | Secreto VAPID_KEYS + iPhone físico del dueño | V2-A-05 |
| V2-C1 | Free tier limitado: sin cargos automáticos; AI quota fallback y cron dedup; backup export disponible. | en desarrollo | supabase/functions/analyze-meal | — | probar el límite de cuota | — | V4-CTA-7 |
| V3-QA1 | Perfil, cuenta, tema y metas sin perder el histórico | en desarrollo | src/features/Account.tsx, src/lib/theme.ts | onboarding.test.tsx, lib/lib.test.ts, e2e/smoke.spec.ts | Google | Cuentas reales | — |
| V3-QA2 | Registrar comida por todos los medios con respaldo manual | en desarrollo | — | App.test.tsx | foto y código reales en iPhone, voz | — | V3-N1 |
| V3-QA3 | Sesión completa de 120 min | en desarrollo | — | training.test.tsx | simulación de 120 min con cambios de pestaña | — | V3-G4, V3-G5 |
| V3-QA4 | Mapa muscular con datos conocidos | verificado local | src/components/BodyMap.tsx | progress.test.ts, capturas claro/oscuro | — | — | V3-G6 |
| V3-QA5 | Google Calendar de punta a punta | en desarrollo | src/data/gcal.ts, src/features/agenda/GoogleCalendar.tsx | scripts/nube.mjs (Google simulado) | probar con Google real | El dueño habilita Google Calendar API y el permiso calendar.app.created | V3-A2 |
| V3-QA6 | Agua y merienda con avisos | no iniciado | — | — | todo | iPhone físico | V3-7 |
| V3-QA7 | Migraciones sin pérdida | en desarrollo | src/data/db.ts | sync.test.ts (v5→v6, aborto, dos conexiones) | RLS con dos usuarios | Permiso del dueño | V3-8 |
| V3-QA8 | Calidad visual comprobada en capturas | en desarrollo | prototypes/ | prototypes/capture.mjs | todas las pantallas definitivas | Decisión visual | — |
| V4-CI | E2E como condición para publicar | no iniciado | .github/workflows/ci.yml | — | que e2e bloquee la publicación | Permiso para subir el cambio | — |

## Hoy

| ID | Requisito | Estado | Código | Prueba | Falta | Depende de | Relacionado |
|---|---|---|---|---|---|---|---|
| V3-4 | Navegación: 5 destinos, acción + global, mini-player, escritorio con rail | en desarrollo | src/App.tsx | e2e/smoke.spec.ts | acción global con 8 registros, mini-reproductor de sesión, barra lateral en escritorio | Decisión visual | V4-HOY |
| V4-HOY | Hoy contextual | en desarrollo | src/features/Today.tsx, src/components/DayPlate.tsx | App.test.tsx, nutrition.test.ts | orden personalizable | Decisión visual | V3-4 |

## Cuenta

| ID | Requisito | Estado | Código | Prueba | Falta | Depende de | Relacionado |
|---|---|---|---|---|---|---|---|
| V3-4b | Registro inicial editable y omitible con preferencias completas | en desarrollo | src/features/Onboarding.tsx | onboarding.test.tsx | experiencia, gimnasio, equipo, descanso, dieta, alergias, presupuesto, zona horaria | — | V2-N-02 |
| V3-A1 | Inicio de sesión con Google separado del calendario | bloqueado | — | — | acceso con Google | Proyecto de Google Cloud del dueño | V4-AGE-1 |
| V4-CTA-1 | Cuenta con Google, correo o invitado | bloqueado | — | — | Google | Proyecto de Google Cloud del dueño | V3-A1 |
| V4-CTA-2 | Recuperación de contraseña | no iniciado | src/features/Account.tsx | — | recuperar contraseña | — | — |
| V4-CTA-4 | Exportar, restaurar y borrar | en desarrollo | src/features/Settings.tsx, src/features/Account.tsx, src/data/backup.ts, supabase/migrations/20261211210000_consents.sql | backup.test.ts, account.test.tsx | aplicar la migración y probar el borrado en la nube real | Permiso del dueño | V2-S4 |
| V4-CTA-8 | Instalación y actualización de la PWA | en desarrollo | vite.config.ts | e2e/smoke.spec.ts | prueba en iPhone | iPhone físico | V2-P1 |

## Datos

| ID | Requisito | Estado | Código | Prueba | Falta | Depende de | Relacionado |
|---|---|---|---|---|---|---|---|
| V3-8 | Arquitectura y migraciones sin pérdida | en desarrollo | src/data/db.ts, src/data/sync.ts | sync.test.ts | una sesión activa entre dispositivos, resolución visible de conflictos | — | V4-CTA-5 |
| V4-CTA-5 | Bandeja de salida transaccional en IndexedDB | verificado local | src/data/db.ts, src/data/sync.ts | sync.test.ts | — | — | V3-8 |
| V4-CTA-6 | Sincronización local primero | en desarrollo | src/data/sync.ts | sync.test.ts | dos dispositivos reales | Cuenta real del dueño | V3-8 |

## Seguridad

| ID | Requisito | Estado | Código | Prueba | Falta | Depende de | Relacionado |
|---|---|---|---|---|---|---|---|
| V4-S0 | SkillSpector instalado y auditoría de herramientas | verificado local | docs/security/SKILL_AUDIT.md | controles benigno y malicioso | — | — | — |
| V4-CTA-3 | Aislamiento por usuario | existente por verificar | supabase/migrations | — | prueba con dos cuentas | Permiso del dueño | V2-S1 |
| V4-CTA-7 | Secretos en servidor, límites y costo cero | en desarrollo | supabase/functions/analyze-meal | — | cuota de almacenamiento por cuenta | — | V2-C1 |
| V4-SEG-1 | Endurecimiento según ISO 27001 y SOC 2 | en desarrollo | docs/security/SEGURIDAD.md, .github/workflows/ci.yml, .github/dependabot.yml | e2e/smoke.spec.ts | ajustes en los paneles, registros de 2 años y copias de la base | Ajustes del dueño; registros y copias requieren plan de pago | pedido del 2026-12-11 |

## Diseño

| ID | Requisito | Estado | Código | Prueba | Falta | Depende de | Relacionado |
|---|---|---|---|---|---|---|---|
| V4-2 | Investigación visual con evidencia | en desarrollo | docs/design/REFERENCE_MATRIX.md | — | WaterMinder, Strong y Cronometer sin revisar; Refcat sin acceso | El dueño autentica Refcat | — |
| V4-5 | Dos propuestas, DESIGN.md, movimiento y componentes | en desarrollo | prototypes/ | prototypes/capture.mjs | tokens, componentes y todas las pantallas | Decisión visual del dueño | — |

## Legal

| ID | Requisito | Estado | Código | Prueba | Falta | Depende de | Relacionado |
|---|---|---|---|---|---|---|---|
| V4-LEG-1 | Documentos legales enlazados: términos, privacidad, cookies y reembolso | en desarrollo | src/features/legal/docs.tsx, src/features/legal/responsable.ts | legal.test.tsx, e2e/smoke.spec.ts | nombre, domicilio y correo del responsable; revisión de un abogado | Datos del dueño | pedido del 2026-12-11 |
| V4-LEG-2 | Dos casillas separadas y registro trazable de cada aceptación | en desarrollo | src/features/legal/Legal.tsx, src/data/consent.ts, supabase/migrations/20261211210000_consents.sql | legal.test.tsx, account.test.tsx | aplicar la migración | Permiso del dueño | pedido del 2026-12-11 |
| V4-LEG-3 | Derechos de cada imagen y programa usado; solo los datos necesarios | verificado local | docs/legal/CUMPLIMIENTO_PERU.md, vite.config.ts | revisión de todos los archivos gráficos del repositorio y de las licencias generadas | — | — | pedido del 2026-12-11 |
| V4-LEG-4 | Leyes peruanas que aplican | en desarrollo | docs/legal/CUMPLIMIENTO_PERU.md | — | inscripción del banco de datos y del envío al extranjero, firma del documento de seguridad y puntos para un abogado | Trámites del dueño | pedido del 2026-12-11 |
