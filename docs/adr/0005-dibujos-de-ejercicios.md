# ADR 0005: dibujos para los ejercicios

Fecha: 2026-12-11. Estado: aceptada.

## Contexto

El dueño pidió fotos por ejercicio para reconocer cuál es cuál, y también que se verifique el derecho de uso de cada imagen. Las apps de referencia (Hevy, Fitbod, MacroFactor Workouts) muestran una miniatura en cada lista y el movimiento en la ficha.

## Opciones

| Opción | Resultado |
|---|---|
| Fotos de `free-exercise-db` o `wrkout/exercises.json` | Descartada: sus mantenedores dicen que no conocen el origen de las fotos |
| `hasaneyldrm/exercises-dataset` | Descartada: los dibujos son de Gym visual, no libres |
| wger | Descartada: licencias mezcladas por imagen y catálogo incompleto |
| Fotos generadas con IA | Descartada: una postura mal dibujada enseña mal el ejercicio |
| **Workout Guide** (Bryl Lim, sobre Everkinetic) | Elegida: CC BY-SA 4.0 clara y cubre los 60 ejercicios (114 desde el 2026-12-11) |

## Decisión

- Dos posiciones por ejercicio en un WebP transparente de unos 12 KB (0,7 MB en total). Va con la app para que funcione sin conexión.
- Se pinta como máscara, con el color del tema. No hace falta una versión clara y otra oscura.
- El dibujo se asocia por `id`. No cambia la base de datos ni la sincronización.
- Las indicaciones de `src/data/howto.ts` son propias. Donde el dibujo no coincide del todo, el texto lo dice: curl de muñeca, elevación lateral en polea y fondos asistidos.
- El crédito aparece en la ficha y en `public/licencias/ejercicios.txt`. Los dibujos adaptados siguen siendo CC BY-SA 4.0; el resto de la app no.

## Consecuencias

- Son dibujos, no fotos. Si el dueño quiere fotos, puede tomar las suyas.
- Los ejercicios propios muestran un icono de mancuerna.
- Un ejercicio nuevo en la biblioteca necesita su dibujo y sus indicaciones: `exercises.test.tsx` falla si faltan.
