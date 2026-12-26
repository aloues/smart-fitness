# Estado del proyecto

Última actualización: 2026-12-26

## Rediseño V4 (S0–S4 y primera parte de S5, publicados el 2026-12-11)

| Fase | Estado |
|---|---|
| S0 — Auditoría de herramientas | Hecha: [SKILL_AUDIT](security/SKILL_AUDIT.md) |
| S1 — Línea base | Hecha: [BASELINE](audit/BASELINE.md) |
| S2 — Referencias visuales | Hecha con material público: [REFERENCE_MATRIX](design/REFERENCE_MATRIX.md). Refcat espera que el dueño inicie sesión |
| S3 — Dos propuestas | Elegida el 2026-12-10: la estructura de A «Discos» con la línea del día de B ([DESIGN](DESIGN.md)) |
| S4 — Rediseño de la app real | Publicado: Hoy, Nutrición, «Tu plato», sesión, resumen y el resto de pantallas con el sistema nuevo. Falta probarlo en iPhone |
| S5 — Funciones que faltan | En curso: lo primero está publicado; también el plan semanal, la revisión semanal, el .ics y la etiqueta |
| S6 — Cierre | En curso, publicado lo primero: documentos legales, aceptaciones y endurecimiento |

El detalle por requisito está en la [matriz](REQUIREMENTS_TRACEABILITY.md): 134 filas. Se edita `requirements.json` y se regenera con `node scripts/requirements.mjs`, que falla si falta un ID.

### Publicado el 2026-12-26 (PR #20): alimentos básicos, corregir recetas y entreno

- **Buscador**: 38 alimentos básicos (`withBasics` en `src/data/foodCatalog.ts`), también como ingredientes. Busca sin tildes.
- **Tus alimentos** (`/nutricion/alimentos`): corregir y borrar alimentos y recetas. Antes no se podía borrar ninguno ni corregir una receta. Lo ya registrado no cambia.
- **Entreno**: la sugerencia de peso desaparece al hacer la primera serie; antes proponía bajar a quien ya iba por encima.
- **Editar rutina**: «Guardar» queda fijo arriba. **Ejercicio**: 5 sesiones y «Ver más».

### Publicado el 2026-12-26 (PR #19): la agenda llega sola a Google, Apple u Outlook

- **Enlace secreto** en Agenda, tres puntos (`Subscribe.tsx`). El calendario lo relee solo; no necesita la API de Google ni permisos. Es de ida: lo que se cambie allá no vuelve.
- **Cómo**: la app sube el .ics a `calendar_feeds` cuando cambia la agenda (`src/data/feed.ts`) y la función `calendar` lo entrega a quien trae la clave. Solo títulos y horarios.
- **Dos teléfonos**: uno atrasado no pisa al que va al día (`seen`). La zona horaria queda fija al crear el enlace.
- **Probado**: `scripts/rls.mjs` (94), `scripts/nube.mjs` y la función real con una fila inventada, ya borrada. **Falta**: suscribirse desde Google y desde un iPhone reales.
- **Codex, 2 rondas:** 9 hallazgos, 8 corregidos; los arreglos de la segunda no tuvieron otra revisión. Se acepta 1: las zonas con horario de verano van sin su definición (Perú sí la lleva).
- **Política de privacidad**: cambia, así que la app pide aceptarla otra vez.

### Publicado el 2026-12-25 (PR #18): rutinas, añadir comida, Nutrición y Ajustes más cortos

- **Rutinas listas y a medida**: plegadas, con «Añadir» fijo al pie. La casilla de la agenda está con las preguntas.
- **Añadir comida**: «Lo que sueles comer» va primero; sin favoritas, el ejemplo ocupa una fila.
- **Nutrición**: sin papeleras; se borra desde la hoja del alimento o deslizando.
- **Ajustes**: siete filas con su estado, cada una con su pantalla.
- **Codex, 1 ronda:** sin fallos en la app; 2 pruebas afinadas. Una dirección de Ajustes que no existe muestra la lista, a propósito.

### Publicado el 2026-12-25 (PR #17): plan servible, Hoy y Progreso

- **Plan**: porciones reales (`UNITS` y `TEMPLATES` en `src/data/foodCatalog.ts`, reparto en `solveMeal`). En 12 perfiles de prueba cada comida queda a menos del 25 % de sus kcal, y casi siempre a menos del 15 %.
- **Hoy**: lo que toca va justo bajo el resumen, y lo olvidado de ayer es una línea que se abre.
- **Codex, 1 ronda:** 4 hallazgos, los 4 corregidos.
- **Progreso**: Cuerpo, Comida y Entreno. «Revisión semanal» y «Tu gasto real» son una sola tarjeta.

### Publicado el 2026-12-25 (PR #16): la agenda como calendario

- **Vistas**: Día, Semana (por horas, con la línea de ahora) y Mes. Gestos y ficha de evento: ver [DESIGN](DESIGN.md).
- **Crear es más corto**: el título es opcional, mover el inicio conserva la duración y «Buscar hueco libre» vive en el formulario.
- **Otros calendarios** (Google, exportar, importar) están en los tres puntos.
- **Auditoría de interfaz** de 14 pantallas, con mejoras propuestas por orden: [UI_2026-12](audit/UI_2026-12.md).
- **Codex, 1 ronda:** 6 hallazgos, 5 corregidos. Se acepta 1: «Deshacer» puede pisar un cambio hecho a la vez en otra pantalla.
- **Google Calendar** sigue de ida y a mano. Falta que el dueño habilite la API y el permiso.

### Publicado el 2026-12-25 (PR #14 y #15): tu semana de entreno, avisos y fluidez

- **Causa**: el dueño añadió las 5 rutinas y no supo qué día iba cada una. Ponerlas en la agenda era un segundo paso y sin él tampoco había avisos de entreno.
- **Semana**: al añadir rutinas se propone una semana; «Guardar mi semana» la pone en Entrenar, Hoy, la agenda y los avisos. «Cambiar días» no toca lo ya pasado. Lógica en `src/domain/week.ts`.
- **Sin tiempo o sin ganas**: versión corta (4 ejercicios, 2 series), pasarlo al primer día libre o saltarlo. Lo pendiente de la semana ofrece lo mismo.
- **Aviso nuevo**: media hora después de la hora de fin, si el entreno sigue sin anotar. Se apaga en Ajustes.
- **Pantalla negra al cerrar «Agregar comida»**: abierta desde un aviso y tras cambiar de modo, la X retrocedía fuera de la app. Reproducido en WebKit 3 de 3 y corregido en todos los «volver» (`goBack`).
- **Codex, 2 rondas:** 14 hallazgos, 11 corregidos. Se aceptan 3: «Deshacer» puede pisar lo que otro teléfono cambie en esos 8 segundos (2), y al cambiar de día se ve un instante lo del anterior (1).
- **Avisos de la app**: arriba, y se quitan con un toque o deslizando. Las hojas se arrastran para cerrar. Probado con ratón en WebKit; con el dedo falta en un iPhone real, porque el simulador de GitHub no entrega los gestos.
- **Fluidez**: con 6 meses de datos y un procesador 6 veces más lento, volver a Entrenar pasa de 0,7 s a 0,2 s, y ninguna pestaña ya vista se queda en blanco. La base local pasa a la versión 10 (índice por día en `sessions`); Supabase no cambia.
- **Cuenta equivocada**: si se entra con una cuenta sin datos, la app dice con qué correo y ofrece entrar con otro.

### Publicado el 2026-12-25 (PR #13): Entrenar en orden y conectado

- **Rutina**: pantalla nueva para mirarla antes de empezar, con los ejercicios numerados, las dos posiciones de cada uno, el último peso, los músculos y los días en que toca. Editar quedó en `/entrenar/rutina/:id/editar`.
- **Sesión**: tira de dibujos con el avance y lista completa en orden. La técnica se abre en una hoja, sin salir del entreno.
- **Cambiar un ejercicio**: salen primero los del mismo músculo y se puede ver cómo se hace antes de elegir.
- **Biblioteca**: cuadrícula de dibujos grandes.
- **Conexiones**: «Tu semana» en Entrenar; Hoy y Agenda abren la rutina; al terminar, la proteína que falta y el próximo entreno.
- **Historial**: muestra 5 y «Ver más»; antes no se podía pasar de 10.
- **Codex, 1 ronda:** 7 hallazgos, 7 corregidos.
- Pruebas: `src/features/training/entorno.test.tsx`.

### Publicado el 2026-12-25 (PR #12 y #13): funciones «premium»

- **Calentamiento**: un toque añade las series previas (barra sola, 50, 70 y 85 %), con pesos que se pueden cargar. Se numeran aparte y no ponen descanso.
- **Recuperación por músculo**: en Progreso, y un aviso en la rutina que toca si su músculo principal está por debajo de 60 %. Es una estimación por series y horas.
- **Semana suave**: se propone tras 6 semanas fuertes seguidas. Mitad de series y cerca de 10 % menos de peso hasta el domingo; la siguiente vez vuelven los pesos de antes.
- **Gasto real**: con 8 pesajes y la mayoría de los días anotados en 4 semanas, calcula las kcal que se gastan, con su margen. Informa; la meta la sigue moviendo la revisión semanal.
- **Carbohidratos según el día**: 200 o 400 kcal de diferencia entre entreno y descanso, con el mismo promedio semanal. También cambia el plan de comidas y la lista de compras.
- **Avisos nuevos**: pesarse (lunes y jueves), agua (apagado de fábrica) y horas de silencio. Necesitan `VAPID_KEYS`, como los demás.
- **Lo planeado y lo hecho**: entrenos y comidas cumplidos esta semana y la pasada, con el tiempo dedicado.
- **Codex, 1 ronda:** 9 hallazgos, 8 corregidos. El otro se acepta: si la agenda cambia, los carbohidratos se reparten otra vez en toda esa semana, también en los días pasados.

**Sin probar:** en iPhone real y con semanas de datos reales. Todo se calcula en el teléfono: no hay tablas ni funciones nuevas en Supabase.

### Publicado el 2026-12-25 (PR #11 y función `analyze-meal` versión 5)

- **Pantalla en negro.** Sin señal y con el permiso de la sesión vencido (dura 1 h), la app esperaba hasta 30 s sin mostrar nada y luego pedía entrar otra vez. Ahora abre con la sesión guardada en el teléfono. Si una pantalla falla, se ve un aviso con «Recargar» en vez de quedar vacía.
- **Escáner.** Lee solo la franja del marco y descansa entre lecturas; suelta la cámara al salir de la app y la abre al volver.
- **Borrar y editar.** Deslizar a la izquierda borra (diario, plato, series, favoritas, historial), con botón y «Deshacer» siempre. Tocar un alimento del diario abre una hoja con cantidad, comida, día, hora y borrar. Escanear o tocar otra vez lo mismo suma a su fila.
- **Entrenar.** Arriba va la rutina que toca (la de la agenda o la más antigua) con un botón. Al acabar un ejercicio se pasa solo al siguiente. Un entreno terminado se puede corregir o borrar.
- **Olvidos.** Al terminar se pueden marcar juntas las series que faltaron; «Anotar uno pasado» se llena con lo de la última vez; un entreno que quedó abierto se cierra con la hora de su última serie; Hoy pregunta por lo que faltó ayer.
- **Fotos de la galería**, con el día y la hora en que se tomaron.
- **Plan de comidas.** Una comida ya registrada se puede cambiar o quitar, y el objetivo se cambia desde el plan con los datos ya puestos.
- **IA.** Instrucciones nuevas para porciones (escala, medidas caseras, valores de referencia, aceite), el modelo razona antes de responder, se comprueba que las kcal cuadren con los macros, y se puede aclarar la foto y calcular otra vez.

- **Saltos al tocar.** En WebKit las filas de ejercicios crecían al llegar a ellas y lo de abajo se movía bajo el dedo (la casilla de la agenda no se marcaba). `content-visibility` queda solo en la biblioteca.
- **Revisión de Codex (1 ronda):** 10 hallazgos, 8 corregidos. No se cambió: una sesión revocada desde otro aparato muestra los datos locales hasta que Supabase responde (precio de abrir sin señal; luego se bloquea), y borrar series del mismo entreno desde dos pestañas a la vez puede quitar otra.

- **Avisos con la app cerrada**: fin del descanso, agenda 15 min antes, comidas sin anotar y entreno olvidado. El teléfono sube los próximos 7 días; la base mira cada 10 s y la función `send-push` espera a la hora exacta. Medido con un aviso real a Chrome: entre 0,3 y 1,3 s de retraso. Sin internet no llegan; dentro de la app sigue sonando.
- **Google Calendar**: la agenda se copia a un calendario aparte, solo de ida y al pulsar el botón. Solo para quien entra con Google.
- **Preferencias que no se guardaban**: «Sonido al terminar el descanso», «Descanso entre series» y el descanso de cada ejercicio volvían solos al valor anterior. También pasa en la versión publicada.
- **Codex, 1 ronda sobre avisos y calendario:** 10 hallazgos, los 10 corregidos (entre ellos: el calendario borraba citas puestas a mano). Los arreglos no tuvieron otra revisión.
- **Primera vez con un ejercicio**: se proponen las repeticiones de la rutina; antes el ✓ no respondía hasta escribirlas.
- **Interfaz**: botón «Volver» en los detalles (en la app instalada no hay barra de Safari; en una rutina pregunta antes de perder cambios), plan de comidas más compacto con un solo botón rojo (la comida de esta hora), calendarios externos plegados en la agenda, lista del resumen sin tocar los bordes, y cronómetro en horas pasados los 60 min.
- **Desayunos con huevo del plan**: toda la proteína salía del huevo (hasta 8, con un 51 % de kcal de más). Ahora son 3 como mucho y el resto lo pone el yogur sin grasa; medido en 108 perfiles, las kcal quedan entre −7 % y +10 %.
- **Safari en el simulador de iPhone**: recorrido completo pasado el 2026-12-25 (iPhone 17, iOS 26.2, 22 capturas, claro y oscuro). `scripts/iphone.mjs` y el trabajo «iPhone» en GitHub. La herramienta de Apple no levanta el dedo (le pasa igual en una página vacía), así que el guion completa los toques y ahí quedan sin probar deslizar para borrar y salir a otra app.
- **Pruebas nuevas**: `e2e/dia.spec.ts` (un día entero con reloj simulado), `scripts/rls.mjs` (76 comprobaciones sobre la base) y avisos y calendario en `scripts/nube.mjs`.

La privacidad pasa a la versión 2026-12-24: la app vuelve a pedir la aceptación.

**Ya instalado en Supabase (2026-12-24):** la función `send-push` (versión 1) y la migración `20261224000000_push.sql`. Comprobado allí: el reloj corre cada 10 s, un visitante no lee ninguna tabla ni ejecuta ninguna función, y sin el secreto la función responde que no está configurada.

**Falta, lo hace el dueño:** 1) `VAPID_KEYS`: hecho el 2026-12-25; 2) en Google Cloud, habilitar Google Calendar API y añadir el permiso `calendar.app.created` (sin él, enviar la agenda da error).

**Sin probar:** iPhone real, un aviso enviado desde la base real y a Apple, Google Calendar real y la precisión de la IA con fotos reales.

### Publicado el 2026-12-11 (PR #9)

- «Continuar con Google» al crear cuenta o entrar. Las casillas se aceptan al volver.
- Quien entra con Google borra su cuenta sin contraseña: confirma con Google y borra antes de 5 min. Migración `20261212000000_delete_google.sql` aplicada por el dueño.
- La política de privacidad nombra a Google (versión 2026-12-12: la app vuelve a pedir la aceptación).

**Sin probar:** el acceso con Google real (solo simulado en Chromium), en iPhone y con la app instalada, y el borrado en la base real. Sin revisión de Codex.

### Publicado el 2026-12-11 (PR #8 y función `analyze-meal` versión 4)

- La IA exige los cuatro macros. Lo ya registrado sin carbohidratos ni grasas no cambia.
- Importar: los ids salen del propio dato, así que el mismo archivo en dos teléfonos sin conexión ya no duplica; en Hevy la clave incluye la hora de fin.

### Publicado el 2026-12-11 (PR #7)

- Agenda por mes, con un punto en los días que tienen algo.
- Rutinas a medida: objetivo, con qué entrenas, días, tiempo y si empiezas. Reglas fijas, sin IA; se ven antes de guardar y se pueden poner en la agenda.
- Traer el historial de Hevy o Strong (.csv): vista previa, pregunta la unidad si el archivo no la dice, deja elegir a qué ejercicio va cada nombre, no duplica y se deshace.
- Fotos de progreso para comparar dos fechas. Solo en el dispositivo: ni nube ni copia. Al cerrar sesión avisa de que se pierden.
- El .ics puede llevar un aviso de 5 a 60 min antes: lo da el calendario del teléfono, con la app cerrada.

No necesita migración de Supabase. La base local pasa a la versión 9 (tabla `photos`, que no se sincroniza).

**Sin probar:** un archivo real de Hevy o de Strong (el formato se armó con lo que documentan otros; las columnas se buscan por nombre), las fotos en un iPhone y el aviso en un calendario real.

Revisado por Codex en 2 rondas; los dos arreglos de la última no tuvieron otra revisión. Efecto de los ids estables: «Deshacer» en un teléfono borra también lo que el otro importó del mismo archivo.

**Faltan los avisos propios con la app cerrada.** Necesitan una tabla nueva, una función programada en Supabase, claves VAPID como secretos y un iPhone con la app instalada para probarlos: hace falta permiso del dueño.

### Publicado el 2026-12-11 (PR #6)

- Comidas favoritas: se guardan desde «Tu plato» o desde una comida del diario y se registran con un toque en «+», con deshacer. Usan los valores corregidos de cada alimento. Trae un ejemplo listo: batido de avena, plátano y algarrobina.
- Rutinas listas: programa de 5 días (Pechito; Espalda y bíceps; Pierna y abs; Torso; Glúteos, isquios y abs) que se copia a las rutinas propias y, si se quiere, a la agenda cada semana. Añadirlo otra vez no duplica ni pisa lo editado.
- Peso de inicio por ejercicio en cada rutina: solo vale la primera vez; después manda lo último que se hizo.
- 54 ejercicios más (114), con dibujo e indicaciones, y búsqueda por los nombres de gimnasio.

No necesita migración. La leche light del ejemplo usa valores genéricos (USDA, 1 % de grasa): hay que corregirlos con la etiqueta.

Revisado por Codex en 2 rondas; los arreglos de la última no tuvieron otra revisión. Queda un caso raro, que ya existía en el plan de comidas: si un teléfono corrige la avena o el plátano del catálogo y otro los añade por primera vez sin conexión, al sincronizar pueden volver los valores genéricos. WebKit se cierra al azar en la máquina de desarrollo, también con la versión publicada; en CI pasa.

**Google:** no está hecho ni el inicio de sesión con Google ni la conexión con Google Calendar. Los dos necesitan que el dueño cree un proyecto en Google Cloud. Hoy el calendario se pasa con archivos .ics. Antes de activar el inicio con Google hay que cambiar `delete_my_account()`, que exige haber entrado con contraseña en el último minuto.

### Publicado el 2026-12-11 (segunda tanda)

Migración `20261211210000_consents.sql` aplicada por el dueño en el editor SQL, función `analyze-meal` versión 3 y PR #4 en `main` (incluye #2 y #3). Comprobado después: tabla, reglas y 33 registros intactos; la función rechaza a quien no tiene sesión; la web abre en Chromium y WebKit sin errores.

- Durante el entreno: la pantalla no se apaga, suena un aviso al acabar el descanso (se puede quitar en Ajustes) y cada ejercicio guarda una nota.
- Al terminar: imagen del entreno para guardar o compartir. Se crea en el teléfono.
- Gráfica de avance por ejercicio (peso, máximo estimado o kilos movidos), semana de calorías por macro y duración de cada rutina.
- Tema claro, oscuro o automático, y entrada suave al abrir un detalle.
- Dibujo, indicaciones y músculos en los 60 ejercicios; buscador sin tildes con filtros por músculo y equipo ([ADR 0005](adr/0005-dibujos-de-ejercicios.md)).
- «El plato del día» en Hoy y Nutrición; agua en vasos.
- Rutina plegable, agenda con una acción a la vista e historial de ejercicio en filas.

- Plan de la semana con lista de compras por pasillo y «Alimentos que no como».
- Revisión semanal: propone un ajuste de la meta y la persona decide.
- Importar calendarios .ics con vista previa, sin duplicados y con deshacer.
- Leer la etiqueta nutricional con una foto.
- Términos, privacidad, cookies y reembolso; dos casillas separadas; registro de aceptaciones ([ADR 0004](adr/0004-aceptaciones.md)).
- Recuperar la contraseña, borrar la cuenta y retirar el permiso de IA.
- [Documento de seguridad](security/SEGURIDAD.md) y [leyes del Perú](legal/CUMPLIMIENTO_PERU.md), con lo que falta.

Comprobado: 137 pruebas, e2e en Chromium y WebKit, capturas en claro y oscuro de 320 a 768 px, `scripts/nube.mjs` (cuenta completa contra un Supabase simulado) y la migración en una base de prueba. Codex revisó cada rama en 2 rondas; los arreglos de la última ronda no tuvieron otra revisión.

**Sin probar:** iPhone físico (también el sonido, la pantalla encendida, y compartir la imagen), dos dispositivos con la nube real, etiquetas reales con Gemini, y recuperar contraseña o borrar cuenta contra el Supabase real.

S5, ya publicado (86 pruebas, e2e en Chromium y WebKit, 2 rondas de Codex):

- Código de barras: cámara en vivo, foto o números. Busca primero en tus alimentos y luego en Open Food Facts; se revisa antes de guardar.
- Etiqueta por 100 g o por porción, con aviso si la energía no cuadra. Los alimentos propios se pueden corregir desde el plato.
- Fibra, azúcares, grasa saturada y sodio del día, diciendo cuántos alimentos traen el dato.
- Mapa muscular (dibujo propio) de 7 días, 4 semanas y por sesión; series directas y de apoyo.
- Superseries, ejercicios por lado, máquina asistida, peso de barra por ejercicio, duplicar rutina y 60 ejercicios.

S4, ya publicado:

- Rediseño completo. Cada comida es un disco cuyo aro reparte su energía por macro; la línea del día une comidas, trabajo y entreno.
- «Tu plato»: se juntan alimentos de foto, texto o lista, se ve el efecto en la meta y se guarda una vez, con deshacer.
- Sesión de un ejercicio a la vez, con la barra cargada, cambio de ejercicio, descanso por ejercicio y resumen con marcas superadas.
- Registro rápido «+» y sesión en curso visibles desde cualquier pestaña.

- Bandeja de sincronización transaccional en IndexedDB (Codex la hizo, Claude la revisó). Falta probarla con la nube real y dos dispositivos.
- Descanso: pausa, −30, +30 y tiempo por defecto editable en Ajustes (180 s).
- Restaurar una copia exportada: añade y reemplaza, nunca borra; todo o nada.
- El promedio de nutrición ya no cuenta un dato desconocido como 0.

Para ver los prototipos: `npx vite --port 5199` y abrir `/prototypes/a.html` o `/prototypes/b.html`. Sus capturas y su recorrido: `node prototypes/capture.mjs`.

## Funciona (verificado)

### Base y nutrición

| Qué | Backlog | Evidencia |
|---|---|---|
| PWA instalable: manifest, íconos propios 192/512/maskable/apple, service worker. Aviso «Hay una versión nueva» con botón Actualizar | P1 (parcial) | `npm run build` genera `sw.js`; banner probado en Chrome |
| Metas diarias kcal/P/C/G/agua, vigentes desde el día en que se guardan (el pasado conserva su meta) | N-02 | `src/App.test.tsx` |
| Registro inicial (una pregunta por pantalla, con Atrás y Omitir): objetivo bajar grasa / mantener / ganar músculo, edad, talla, peso, actividad → metas de kcal, macros y agua; se puede rehacer en Ajustes | N-02 | `src/domain/plan.test.ts`, `src/features/onboarding.test.tsx` |
| Plan de comidas diario según metas y objetivo: 4 comidas, 3 opciones cada una, gramos calculados, «Registrar» lo pasa al diario. Catálogo de 19 alimentos (USDA) | extra | `src/domain/plan.test.ts`, prueba de flujo |
| Hoy: kcal restantes, barra de macros y agua, lo siguiente, línea del día e idea de proteína sacada del historial | P1 | `src/domain/day.test.ts`, capturas 320–768 en Chromium y WebKit |
| Diario por fecha y comida: añadir, editar gramos, eliminar con deshacer, navegar días, «Copiar de ayer» | N-01 | pruebas de flujo |
| Alimentos propios por 100 g o por porción; vacío = desconocido, no cero; coma decimal; recientes primero | N-03 (parcial), N3 | `src/domain/nutrition.test.ts` |
| Recetas: ingredientes, peso final cocido, porciones; si a un ingrediente le falta un dato, la receta lo marca como desconocido | N-03, N6 | `src/features/nutrition.test.tsx` |
| Hoy: consumido / meta, restante y exceso separados, aviso de datos faltantes, «Lo siguiente» de la agenda | N2 | pruebas unitarias y de flujo |
| Agua +250 ml | N-04 (parcial) | Chrome 390 px |
| Exportar todos los datos a JSON | S4 (parcial) | botón en Ajustes |

### Entrenar

| Qué | Backlog | Evidencia |
|---|---|---|
| Biblioteca de 114 ejercicios en español, con los nombres de gimnasio en el buscador («peck deck») + ejercicios propios | G-01, G-02 (parcial) | `src/data/exercises.ts` |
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

### Cuenta y nube

| Qué | Backlog | Evidencia |
|---|---|---|
| Login con correo y contraseña (Supabase Auth), pantalla de bienvenida antes del registro, opción «Usar sin cuenta» | S1 | Chrome: error real «Correo o contraseña incorrectos» desde Supabase |
| Sincronización: el teléfono sigue siendo la fuente principal y funciona sin internet; cada cambio se sube a `public.records` (una fila por registro, borrados marcados) y se descarga lo nuevo de otros dispositivos. Los cambios locales pendientes no se pisan. Tras la revisión de Codex (2026-12-10): datos aislados por cuenta (cerrar sesión sube lo pendiente y borra el dispositivo; otra cuenta ve un bloqueo), descarga filtrada por cuenta, cursor sin saltos, un ciclo entre pestañas, primera vinculación «gana la nube» | S2 | `src/data/sync.test.ts` |
| Base: proyecto `smart-fitness` (São Paulo, plan gratis) en la organización «Aloues Proyects». RLS: cada usuario solo lee/escribe sus filas; anónimos sin acceso | S3 | `supabase/migrations/20261210025000_records_sync.sql`, asesor de seguridad: 0 avisos |

### Progreso

| Qué | Backlog | Evidencia |
|---|---|---|
| Peso corporal y cintura con media móvil de 7 días; gráfica y vista de tabla | N-05 | `src/features/progress.test.tsx` |
| Promedios de nutrición de 7 días (solo días con registros) | N-05 | `src/domain/progress.test.ts` |
| Tonelaje por semana (8 semanas), series por grupo muscular, mapa de asistencia de 12 semanas | G-07, G-11 (sin mapa corporal) | pruebas + Chrome |

Comandos verificados: `npm test` (86/86), `npm run typecheck`, `npm run lint`, `npm run build`. Revisado en Chrome a 390 px, modo claro y oscuro, sin desbordes horizontales.

E2E (`npm run test:e2e`, Playwright): primer uso hasta Hoy y pestañas sin desborde en Chromium 320/430/1440 y WebKit 390/768; app sin conexión tras la primera visita (Chromium). Corre en CI (job `e2e`, aún no bloquea la publicación). Encontró y se corrigió: el service worker no se registraba durante la bienvenida.

## No funciona todavía

- Recuperar contraseña olvidada: no está hecho.
- Riesgo aceptado: una escritura que confirma más de 2 min tarde se recupera en la relectura semanal completa.
- Pendientes de la revisión de Codex (P2): cuota de almacenamiento por cuenta, avisar si falla el guardado por falta de espacio.
- Sincronización: no probada todavía con una cuenta real en dos dispositivos (falta que el usuario cree su cuenta).
- Prueba de RLS con usuarios A/B dentro de la base: se rechazó ejecutarla (insertaba usuarios temporales); revisado con el asesor de seguridad (0 avisos) y lectura de las políticas.
- Entrenar: cardio con tiempo y distancia (G-10), perfiles por gimnasio/máquina (G-02 completo).
- Avisos: `VAPID_KEYS` puesta y reconocida por el servidor (2026-12-25). Ningún teléfono los ha activado todavía: falta la prueba en el iPhone.
- Nutrición con IA (foto, texto y dictado del teclado): la clave está puesta y la función responde (5 análisis correctos el 2026-12-10 y un fallo 502 por saturación de Gemini). El reintento automático ante esa saturación está en el código, **sin desplegar**. Faltan medir la precisión con fotos reales, el analizador local de texto y leer etiquetas con foto.
- No probado en iPhone físico.

## Avisos

- `npm audit`: 4 avisos moderados en `workbox-build`/`minimatch`, usados solo al compilar (no llegan a la app).
- Publicada: https://aloues.github.io/smart-fitness/ (repo público github.com/aloues/smart-fitness). Cada push a `main` corre lint, pruebas y build y, si pasan, publica.
- GitHub Actions avisa que checkout/setup-node/deploy-pages v4 usan Node 20 (obsoleto); funcionan, actualizar cuando salgan sus versiones nuevas.

## Siguiente tarea

0. Medir la IA con 5 a 10 platos pesados en balanza.
1. El dueño comprueba que el «correo de asistencia» de Google no sea su correo personal.
2. Ya hay 3 cuentas y los registros siguen abiertos: el dueño confirma que son las suyas y los cierra en Supabase.
3. El dueño habilita Google Calendar API (`VAPID_KEYS` ya está).
4. Probar en iPhone, en dos dispositivos y con un archivo real de Hevy o Strong.
5. Probar en la nube real, con una cuenta de prueba, el borrado de cuenta y la recuperación de contraseña.
