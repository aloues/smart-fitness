# Diseño: sistema «Discos»

Elegido por el dueño el 2026-12-10: la estructura del prototipo A con la línea del día del B. Los valores viven en `src/index.css`; aquí está el porqué.

## La idea

Los discos del gimnasio cuentan todo el día. El plato del día es un aro que se llena hasta la meta, cada comida es un disco y la sesión muestra la barra tal como se arma.

## Color

| Token | Uso |
|---|---|
| `--rojo` | Proteína. También la acción principal (`--boton`), con texto blanco |
| `--azul` | Carbohidratos |
| `--ama` | Grasa |
| `--vivo` | Agua y avance |
| `--verde` | Hecho y descanso, con texto blanco |
| `--fg` / `--bg` | Negro y blanco invertidos para lo siguiente que toca |

El color nunca va solo: los macros llevan su nombre, visible o para lectores de pantalla. Los textos cumplen contraste 4.5:1 en claro y oscuro. El tema sigue al teléfono salvo que la persona elija otro en Ajustes; cada color se define una vez con `light-dark()`.

## Letra

Archivo variable, guardada en la app para que funcione sin conexión (licencia OFL en `public/licencias/`). Los números que importan usan el ancho 125 % (`.ancho`). No hay otra familia.

## Orden de la app

1. **Hoy**: cuánto queda, qué sigue y la línea del día.
2. **Nutrición**: lo mismo con detalle para corregir.
3. **Entrenar**: qué toca hoy y qué se trabaja, la semana de lunes a domingo, las demás rutinas (plegadas) y el historial.
4. **Agenda** y **Progreso**.

### El plato del día

El mismo aro de cada comida, en grande. Lo lleno es lo comido, repartido por la energía de cada macro; el hueco es lo que queda. En el centro van las kcal restantes, al lado cada macro con lo comido y su meta, y debajo el agua en vasos de 250 ml. Hoy y Nutrición usan la misma pieza (`DayPlate`), así que nunca se contradicen. Se comparó con un arco y con barras de la semana: `prototypes/calorias.html`.

El «+» está en la fila de las pestañas, nunca encima del contenido. Con una sesión en curso, su franja aparece sobre las pestañas en todas las pantallas. Añadir comida y la sesión ocupan toda la pantalla, con las acciones al pie, al alcance del pulgar.

## Decisiones de recorrido

- **Comer**: se juntan alimentos en «Tu plato» desde cualquier modo y se guarda una vez. La cantidad propuesta es la última usada y lo habitual de esa comida sale primero. Se ve cómo quedaría la meta antes de guardar.
- **Entrenar**: un ejercicio a la vez. La reserva (RIR) se pregunta después de la serie, que es cuando se sabe.
- **La semana manda**: cada rutina tiene su día. Al añadir rutinas se propone una semana ya repartida y se guarda con un botón; de ahí salen Hoy, la agenda y los avisos. Si hoy se descansa, se dice, y no hay botón de empezar.
- **Siempre hay una salida**: un entreno que cuesta se hace corto, se pasa al primer día libre o se salta, con «Deshacer». Lo que quedó pendiente sale en la semana sin reproches.
- **Mirar antes de editar**: tocar una rutina la enseña (orden, músculos, días y último peso); «Editar» es un botón dentro.
- **Un ejercicio se reconoce por sus dos posiciones**: donde se va a entrenar, inicio y final van juntos, con número y nombre al lado. La biblioteca es una cuadrícula de dibujos grandes. El fondo del dibujo es blanco en claro, para que se distinga.
- **La técnica no saca de donde estás**: tocar un dibujo abre una hoja encima. Desde el entreno, el historial es un enlace dentro de ella.
- **Cada pantalla lleva a la siguiente**: la agenda y Hoy abren la rutina, la rutina se pone en la agenda, la semana lleva al resumen y el resumen dice qué falta comer y qué toca después.
- **Reconocer un ejercicio**: cada lista lleva su dibujo y la ficha muestra el movimiento, cómo se hace, en qué fijarse y los músculos ([ADR 0005](adr/0005-dibujos-de-ejercicios.md)). El movimiento se puede detener, y con «reducir movimiento» se ven las dos posiciones quietas.
- **Durante el entreno, manos libres**: la pantalla sigue encendida, el final del descanso suena sin cortar la música y la nota del ejercicio está a la vista.
- **Compartir es opcional y se ve antes**: la imagen del entreno usa siempre los colores oscuros y el mapa muscular propio, nunca los dibujos con licencia.
- **Moverse solo si orienta**: al entrar en un detalle la pantalla llega desde la derecha. Las pestañas cambian al instante y «atrás» no se anima, porque el gesto del teléfono ya lo hace. No se usa `startViewTransition`: WebKit 27.2 se cierra con la lista de ejercicios (2026-12-11).
- **El aviso es una notificación**: entra por arriba, no tapa los botones del pulgar y se quita tocándolo o deslizándolo hacia arriba. Las hojas se cierran arrastrando su cabecera hacia abajo. El gesto es uno (`useFling`): sigue al dedo y cuenta la distancia o la rapidez.
- **Volver a una pestaña es instantáneo**: se muestra lo último que se vio y se corrige al leer la base (`useKept`).
- **La agenda es un calendario** (Google Calendar en el teléfono como referencia): Día y Semana por horas, Mes con nombres. Se ven los huecos y lo que se cruza va lado a lado. Tocar un hueco crea ahí, tocar un evento abre su ficha, deslizar de lado cambia de día. La vista elegida se recuerda.
- **Color por tipo de evento** (`.ev-*`): solo en la agenda y siempre con el nombre. No son los colores de los macros.
- **El plan se sirve, no se calcula**: huevos, rebanadas, cucharaditas y medias piezas, con el peso al lado. Cada alimento tiene un mínimo y un máximo normales en un plato.
- **Progreso en tres partes** (Cuerpo, Comida, Entreno). La revisión semanal enseña los números y el botón; el porqué va plegado.
- **Primero lo de siempre**: al añadir comida salen arriba los alimentos que se repiten en esa comida (dos veces o más), con su última cantidad. Al buscar hay una sola lista.
- **Buscar encuentra algo desde el primer día**: 38 alimentos básicos, crudos y cocidos, sin crearlos y sin tildes. El corregido por la persona manda sobre el básico.
- **Lo que se guarda se puede corregir y borrar**: también recetas y alimentos («Tus alimentos»), con «Deshacer».
- **Una fila, un toque**: tocar un alimento registrado abre su hoja, donde está «Borrar». Deslizar es el atajo. Sin papeleras repetidas.
- **Elegir rutinas**: van plegadas, con el botón de añadir fijo al pie y sin pestañas.
- **Ajustes es una lista** que dice cómo está cada cosa; cada fila abre su pantalla (`/ajustes/metas`, `/ajustes/avisos`…), y los enlaces llegan directo a ella.
- **Una acción a la vista**: la ficha de un evento pone arriba lo que casi siempre se hace (Iniciar, Registrar o Hecho) y debajo lo demás, con «Deshacer» en el aviso.
- **Deshacer antes que confirmar**: solo se pregunta cuando se pierde algo que no se puede recuperar.
- **Lo desconocido se dice**: gris en el aro y «sin dato» en el texto, nunca cero.

## Escritura

Frases cortas y en minúscula normal. Sin puntos medios para juntar datos ni etiquetas en mayúsculas.
