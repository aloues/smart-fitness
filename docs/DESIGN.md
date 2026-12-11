# Diseño: sistema «Discos»

Elegido por el dueño el 2026-12-10: la estructura del prototipo A con la línea del día del B. Los valores viven en `src/index.css`; aquí está el porqué.

## La idea

Los discos del gimnasio cuentan todo el día. Los macros son discos que se cargan en una barra, cada comida es un disco y la sesión muestra la barra tal como se arma.

## Color

| Token | Uso |
|---|---|
| `--rojo` | Proteína. También la acción principal (`--boton`), con texto blanco |
| `--azul` | Carbohidratos |
| `--ama` | Grasa |
| `--vivo` | Agua y avance |
| `--verde` | Hecho y descanso, con texto blanco |
| `--fg` / `--bg` | Negro y blanco invertidos para lo siguiente que toca |

El color nunca va solo: los macros llevan su nombre, visible o para lectores de pantalla. Los textos cumplen contraste 4.5:1 en claro y oscuro.

## Letra

Archivo variable, guardada en la app para que funcione sin conexión (licencia OFL en `public/licencias/`). Los números que importan usan el ancho 125 % (`.ancho`). No hay otra familia.

## Orden de la app

1. **Hoy**: cuánto queda, qué sigue y la línea del día.
2. **Nutrición**: lo mismo con detalle para corregir.
3. **Entrenar**: primero la rutina que lleva más tiempo sin hacerse.
4. **Agenda** y **Progreso**.

El «+» está en la fila de las pestañas, nunca encima del contenido. Con una sesión en curso, su franja aparece sobre las pestañas en todas las pantallas. Añadir comida y la sesión ocupan toda la pantalla, con las acciones al pie, al alcance del pulgar.

## Decisiones de recorrido

- **Comer**: se juntan alimentos en «Tu plato» desde cualquier modo y se guarda una vez. La cantidad propuesta es la última usada y lo habitual de esa comida sale primero. Se ve cómo quedaría la meta antes de guardar.
- **Entrenar**: un ejercicio a la vez. La reserva (RIR) se pregunta después de la serie, que es cuando se sabe.
- **Deshacer antes que confirmar**: solo se pregunta cuando se pierde algo que no se puede recuperar.
- **Lo desconocido se dice**: gris en el aro y «sin dato» en el texto, nunca cero.

## Escritura

Frases cortas y en minúscula normal. Sin puntos medios para juntar datos ni etiquetas en mayúsculas.
