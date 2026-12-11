# 0004 — Registro de aceptaciones

Fecha: 2026-12-11. Estado: aceptada; la migración todavía no está aplicada.

**Contexto.** El dueño pidió dos casillas separadas en cada formulario y un registro trazable. La ley pone la carga de la prueba en quien trata los datos.

**Decisión.**
- Las casillas están en el formulario de cuenta y, para quien no pasa por él, en una pantalla previa. Nadie llega a otro formulario sin haber aceptado. No se repiten al anotar cada comida: sería el mismo permiso muchas veces, y cansa hasta que nadie lo lee.
- La IA tiene su propio permiso, porque envía datos a Google.
- Cada aceptación es una fila nueva: documento, versión, acción, forma, hora del teléfono y hora del servidor. Ni la app ni la persona pueden cambiarla o borrarla; retirar un permiso es otra fila.
- Cada documento tiene una versión con fecha. Una prueba falla si cambia el texto, para que no se olvide subir la versión. Al subirla, la app vuelve a preguntar.
- Sin aceptación vigente no se sincroniza.

**Consecuencias.**
- No se guardan IP ni modelo de teléfono: sería recoger más datos de los necesarios.
- Quien usa la app sin cuenta tiene el registro solo en su dispositivo. Sus datos tampoco salen de ahí.
- Al borrar la cuenta se borra también la prueba de aceptación. Se prefirió cumplir del todo el borrado; un abogado puede aconsejar conservar una constancia.
- La migración va **antes** que la web: sin la tabla, la sincronización falla.
