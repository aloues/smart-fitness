# Movimiento

El movimiento responde a una acción o muestra un cambio de cantidad. Nada se anima solo al entrar a una pantalla, salvo el barrido mientras la IA analiza una foto.

| Qué | Duración | Curva |
|---|---|---|
| Pulsar (botones al 96 %) | 120 ms | `--out` |
| Hoja inferior y avisos | 220–300 ms | `--out` |
| Discos del día al cargarse | 600 ms | `--spring` |
| Disco que entra en la barra de la sesión | 350 ms | `--spring` |
| Aro de una comida y barras de avance | 400–500 ms | `--out` |
| Cuenta del descanso | continua | lineal |

Solo se animan `transform` y `opacity`, más el trazo de los aros. Con «reducir movimiento» activado, todo cambia al instante.
