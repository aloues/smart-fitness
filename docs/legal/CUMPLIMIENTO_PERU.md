# Leyes del Perú que aplican a Smart Fitness

Revisado el 2026-12-11 con los textos oficiales enlazados. Los reglamentos se leyeron en parte a través de una traducción. **Esto no reemplaza a un abogado:** lo marcado con ⚖️ necesita su opinión.

Estado: ✅ hecho en la app · 👤 lo hace el dueño · ⚖️ consultar.

## 1. Datos personales: Ley 29733 y DS 016-2024-JUS

Es la más importante. La app guarda peso, medidas y comidas, que la ley puede considerar datos de salud, es decir **sensibles**. Hay una excepción para el uso doméstico, pero no conviene apoyarse en ella: el registro está abierto a cualquiera. ⚖️

| Obligación | Dónde | Estado |
|---|---|---|
| Permiso libre, previo, informado y expreso. Vale marcar una casilla | Reglamento, art. 5 y 6 | ✅ Dos casillas separadas, sin marcar de antemano, cada una con su enlace |
| Poder demostrar el permiso | Art. 9 | ✅ Qué documento, qué versión, cuándo y cómo. 👤 Falta autorizar la tabla en la base real |
| Retirar el permiso con facilidad | Art. 10 | ✅ Ajustes → Privacidad y documentos |
| Decir quién es el responsable y su domicilio | Ley, art. 18 | 👤 **Faltan nombre, domicilio y correo.** La CI impide publicar sin ellos |
| Decir qué datos, para qué, quién los recibe, en qué país y por cuánto tiempo | Ley, art. 18 | ✅ Política de privacidad |
| Pedir solo lo necesario | Ley, art. 7 y 8 | ✅ Revisado campo por campo (sección 6) |
| Derechos de acceso, corrección, cancelación y oposición | Ley, art. 18 a 22 | ✅ Exportar, corregir y borrar desde la app. 👤 Contestar el correo en plazo: 8, 20 o 10 días hábiles |
| Inscribir el banco de datos | Art. 42 y 45 | 👤 [Trámite de la ANPD](https://www.gob.pe/8060-inscribir-banco-de-datos-en-el-registro-nacional-de-proteccion-de-datos-personales) |
| Comunicar el envío al extranjero (Brasil y Estados Unidos) | Art. 21 | 👤 [Trámite de la ANPD](https://www.gob.pe/9253-inscribir-flujo-transfronterizo-de-datos-personales) |
| Documento de seguridad aprobado y con fecha | Art. 47 | ✅ [Redactado](../security/SEGURIDAD.md). 👤 Falta firmarlo |
| Avisar de incidentes en 48 horas | Art. 34 y 35 | ✅ Procedimiento escrito |
| Guardar registros de acceso 2 años y hacer copias | Art. 46 y 48 | ❌ El plan gratuito de Supabase no alcanza. ⚖️ Qué se exige a un proyecto de 3 personas |
| Oficial de datos personales | Art. 37 | ⚖️ Por tratar datos sensibles. Para las entidades más pequeñas el plazo empieza el 2028-11-30 |

**Multas:** leves, de 0,5 a 5 UIT; graves, de 5 a 50; muy graves, de 50 a 100. El tope es el 10 % del ingreso bruto anual.

## 2. Inteligencia artificial: Ley 31814 y DS 115-2025-PCM

El uso personal está exento. Fuera de eso, reconocer alimentos no figura entre los usos prohibidos ni parece de riesgo alto, que cubre el diagnóstico y el pronóstico de salud. ⚖️

- ✅ La app avisa de que es IA, pide un permiso aparte y no guarda nada sin revisión.
- ✅ Todo se puede anotar a mano.
- 👤 El plan gratuito de Gemini permite que Google revise lo enviado. La política lo dice; el plan de pago tiene otras condiciones.

## 3. Consumidor: Ley 29571 y Ley 32495

- **Reembolso.** ✅ La política dice la verdad: no hay cobros y no hay nada que devolver.
- **Libro de Reclamaciones.** No parece aplicar, porque la app no vende nada. Si un día se cobra, hay que ponerlo **antes** del primer cobro. ⚖️
- ✅ Los términos no quitan derechos del consumidor ni prometen resultados de salud.

## 4. Cookies

No encontré una ley peruana específica de cookies; si identifican a alguien se aplica la 29733. ✅ La app no usa cookies de seguimiento, y la política explica lo que guarda en el navegador.

## 5. Derechos de imágenes, letra y programas: D. Leg. 822

Se revisaron todos los archivos gráficos del repositorio. **No hay fotos ni logos de terceros. Las únicas ilustraciones de terceros son los dibujos de los ejercicios, con licencia libre y crédito.**

| Recurso | Origen | Derecho de uso |
|---|---|---|
| Íconos de la app (`public/icon-*.png`, `apple-touch-icon.png`) | Generados por `scripts/icons.mjs` | Propio |
| Mapa muscular, discos y gráficos | Dibujados en el código | Propio |
| Dibujos de los ejercicios (`public/ejercicios/`) | Everkinetic, ampliados por Bryl Lim en Workout Guide | CC BY-SA 4.0: crédito en la ficha y en `licencias/ejercicios.txt`, cambios indicados, y los dibujos adaptados conservan la misma licencia |
| Letra Archivo | Omnibus-Type | Licencia OFL, incluida en `public/licencias/` |
| Íconos de la interfaz | Lucide | ISC, en `licencias/programas.txt` |
| React, Supabase, Dexie y demás programas | Sus autores | MIT o Apache 2.0; `programas.txt` se genera al compilar |
| Lector de códigos | ZXing-C++ | Apache 2.0, en `licencias/lector-de-codigos.txt` |
| Datos de productos | Open Food Facts | ODbL, con enlace a la ficha. No se muestran sus fotos |
| Valores de alimentos | USDA FoodData Central | Dominio público |
| Fotos de los usuarios | Cada persona | No se publican ni se guardan |

Las capturas de otras apps que sirvieron de referencia de diseño no están en la app publicada. «Smart Fitness» es un nombre descriptivo: ⚖️ conviene [buscarlo en Indecopi](https://www.gob.pe/indecopi) antes de usarlo como marca.

## 6. Datos que se piden

| Dato | Para qué | ¿Se puede omitir? |
|---|---|---|
| Correo y contraseña | Respaldo entre dispositivos | Sí, se usa sin cuenta |
| Edad, talla, peso, variante de la fórmula y actividad | Son las entradas de la fórmula de energía | Sí, las metas se ponen a mano |
| Cintura | Progreso | Sí |
| Cámara | Código, etiqueta o plato | Sí, solo se activa al tocar |

No se pide nombre, teléfono, DNI, dirección, fecha de nacimiento, ubicación ni contactos.

## Pendiente del dueño, en orden

1. Dar el nombre, el domicilio y el correo que aparecerán en los documentos. Serán **públicos**.
2. Firmar el documento de seguridad.
3. Inscribir el banco de datos y el envío al extranjero; después, poner el código en `responsable.ts`.
4. Pedir a un abogado que revise lo marcado con ⚖️.

## Fuentes

- [Reglamento DS 016-2024-JUS](https://www.gob.pe/institucion/anpd/normas-legales/6554453-16-2024-jus)
- [Reglamento de IA, DS 115-2025-PCM](https://busquedas.elperuano.pe/api/visor_html/2436426-1)
- [Ley 32495, Libro de Reclamaciones](https://busquedas.elperuano.pe/api/visor_html/2457203-1)
- [Condiciones de la API de Gemini](https://ai.google.dev/gemini-api/terms)
