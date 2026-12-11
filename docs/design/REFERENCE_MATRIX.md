# Matriz de referencias visuales

Fecha de captura: 2026-12-10. Origen: imágenes oficiales de la App Store (EE. UU., iPhone). Las imágenes se guardan solo en local (`.playwright-mcp/references/`, ignorado por Git) y no entran en la app ni en el repo.

**Límite de esta evidencia:** son capturas promocionales elegidas por cada empresa. Muestran diseño y contenido, no el recorrido completo ni el movimiento. El único movimiento observado es un fragmento público de 26 segundos de Symmetry.

`V` = observado visualmente · `D` = documentado sin captura · `X` = no verificable

## Por flujo

| Flujo | Referencias | Estado | Patrón observado | Adaptación propia |
|---|---|:-:|---|---|
| Hoy | Cal AI, Fitia, MacroFactor | V | Un número dominante (kcal que quedan) y los macros subordinados | A: los macros son discos que cargan una barra. B: una frase con el saldo |
| Semana | Fitia, Symmetry | V | Tira de 7 días con marca de cumplimiento | Días entrenados como discos, sin castigar los vacíos |
| Cámara | Cal AI, Cronometer | V | Cámara a pantalla completa, esquinas de encuadre, tira de modos | Igual estructura, modos en español y salida manual siempre visible |
| Revisión de comida | Cal AI, Fitia | V | Hoja con total, macros y cantidades editables; «corregir» junto a «listo» | Cada ingrediente se ajusta en gramos y se avisa de lo que la foto no ve |
| Buscar alimento | MacroFactor, Cronometer | V | Varias entradas al mismo nivel; la fuente del dato a la vista | Pendiente de construir |
| Entreno activo | Symmetry, Hevy, Strong, Fitbod, Alpha Progression | V | Tabla serie/anterior/kg/reps, fila hecha en verde, fila objetivo resaltada | Tabla más un panel de ajuste junto al pulgar |
| Descanso | Strong, Hevy | V | Cuenta grande con duración total, −10/+10 y saltar; tiempo por ejercicio | −30/+30, pausa y saltar; sigue visible fuera de la sesión |
| Discos por lado | Strong | V | Discos de colores con cantidad | Barra dibujada con los discos reales |
| Selector de ejercicio | Fitbod, MacroFactor Workouts | V | Miniaturas y filtro por músculo y gimnasio | Pendiente: exige imágenes con licencia |
| Rutina | Fitbod, Alpha Progression | V | Duración estimada, músculos objetivo, tabla de periodización | Pendiente |
| Mapa muscular | Symmetry, MacroFactor Workouts, Fitbod | V | Cuerpo frontal y posterior coloreado por una métrica | Dibujo propio, sin rangos competitivos |
| Agenda | Structured | V | Línea vertical con cápsulas de alto proporcional a la duración | B la usa como Hoy; en A iría a Agenda |
| Progreso | MacroFactor, Strong, Cronometer, Hevy | V | Barras semanales con línea de meta, tendencias por periodo, «qué cambió» | Pendiente |
| Agua | WaterMinder, Cronometer | V | Porcentaje más «falta X», vasos con volumen propio | Botón +250 ml con deshacer |
| Recordatorio | WaterMinder | V | Aviso corto en pantalla bloqueada con acción | Texto neutro y privado; pendiente |
| Recuperación | Gentler Streak, Fitbod | V | Estado como rango, lenguaje sin culpa | Siempre «estimado» |
| Registro inicial | Symmetry (video) | V | Una pregunta por pantalla, «Continuar» apagado hasta elegir, regla para el peso | Ya existe una versión; se rehará con la dirección elegida |
| Movimiento entre pantallas | Symmetry (26 s) | V | Puntos que se estiran, selección que invierte colores | Medidores que continúan desde su valor anterior |
| Movimiento del resto | — | X | El video de Strong no cargó y el de pago de ScreensDesign no se abrió | — |
| Acceso con cuenta | — | X | Ninguna captura oficial lo muestra | — |

## Fuentes

| App | Versión | Capturas | Enlace |
|---|---|--:|---|
| Symmetry | 8.1.0 | 10 | https://apps.apple.com/us/app/id6474446718 |
| Cal AI | 26.49.0 | 4 | https://apps.apple.com/us/app/id6480417616 |
| Hevy | 3.4.2 | 10 | https://apps.apple.com/us/app/id1458862350 |
| Fitbod | 8.42.0 | 10 | https://apps.apple.com/us/app/id1041517543 |
| MacroFactor | 5.8.15 | 10 | https://apps.apple.com/us/app/id1553503471 |
| MacroFactor Workouts | 1.5.1 | 9 | https://apps.apple.com/us/app/id6737156524 |
| Fitia | 25.4.3 | 10 | https://apps.apple.com/us/app/id1448277011 |
| Structured | 5.0.1 | 8 | https://apps.apple.com/us/app/id1499198946 |
| Alpha Progression | 7.7.1 | 8 | https://apps.apple.com/us/app/id1462277793 |
| Gentler Streak | 6.1 | 10 | https://apps.apple.com/us/app/id1576857102 |
| WaterMinder | 8.3.11 | 10 | https://apps.apple.com/us/app/id653031147 |
| Strong | 6.6.1 | 6 | https://apps.apple.com/us/app/id464254577 |
| Cronometer | 4.60.8 | 9 | https://apps.apple.com/us/app/id1145935738 |

Refcat puede aportar recorridos completos, pero exige que el dueño inicie sesión.

## La app actual frente a las referencias

| Pantalla | Lo que se ve hoy | Lo que hacen las referencias |
|---|---|---|
| Hoy | Cinco tarjetas blancas del mismo peso; el botón «+» tapa «Añadir»; la sesión en curso no aparece | Una sola pieza domina y la acción siguiente se ve sin bajar |
| Entreno | Todos los ejercicios abiertos a la vez: unos 2800 px de alto con 5 ejercicios | Un ejercicio a la vez, con acceso rápido al resto |
| Añadir comida | La foto es una opción más dentro de un formulario | La cámara es la pantalla |
