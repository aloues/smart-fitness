# 0004 — Registro de aceptaciones

Fecha: 2026-12-11. Estado: aceptada; la migración todavía no está aplicada.

**Contexto.** El dueño pidió dos casillas separadas en cada formulario y un registro trazable. La ley pone la carga de la prueba en quien trata los datos.

**Decisión.**
- Las casillas están en el formulario de cuenta y, para quien no pasa por él, en una pantalla previa. Nadie llega a otro formulario sin haber aceptado. No se repiten al anotar cada comida: sería el mismo permiso muchas veces, y cansa hasta que nadie lo lee.
- La IA tiene su propio permiso, porque envía datos a Google.
- Cada aceptación es una fila nueva: documento, versión, acción, forma, hora del teléfono y hora del servidor. Ni la app ni la persona pueden cambiarla o borrarla; retirar un permiso es otra fila.
- Cada documento tiene una versión con fecha. Una prueba falla si cambia el texto, para que no se olvide subir la versión. Al subirla, la app vuelve a preguntar.
- Cada aceptación lleva su cuenta. La de otra persona, la de un acceso fallido o la de quien usaba el dispositivo sin cuenta no sirven: al entrar se vuelve a marcar.
- Sin aceptación vigente la app no sincroniza, y la base rechaza guardar datos de una cuenta que nunca aceptó. Leer lo propio sí se permite: quien ya tiene cuenta puede entrar sin marcar las casillas, y la app solo le deja aceptar, descargar sus datos o borrar la cuenta.
- El permiso de IA se comprueba en el servidor antes de enviar a Google. Retirarlo en un dispositivo vale en todos.

**Consecuencias.**
- No se guardan IP ni modelo de teléfono: sería recoger más datos de los necesarios.
- Quien usa la app sin cuenta tiene el registro solo en su dispositivo. Sus datos tampoco salen de ahí.
- Al borrar la cuenta se borra también la prueba de aceptación. Se prefirió cumplir del todo el borrado; un abogado puede aconsejar conservar una constancia.
- La base comprueba que se aceptó alguna versión; que sea la vigente lo exige la app.
- La migración va **antes** que la web: sin la tabla, la sincronización falla. Entre una y otra, la versión publicada no podrá subir cambios ni usar la IA; los cambios quedan en el teléfono y suben al actualizar.
