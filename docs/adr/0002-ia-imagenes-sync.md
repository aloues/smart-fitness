# ADR 0002 — IA, imágenes, almacenamiento y sincronización

- **Estado:** propuesta, pendiente de que el usuario confirme los puntos marcados ❓.
- **Fecha:** 2026-12-09.
- **Contexto:** 3 usuarios (el dueño y 2 amigos). Supabase Free: 500 MB de base de datos, 1 GB de Storage y 5 GB/mes de egress; el proyecto se pausa tras 1 semana sin actividad. Gemini en el plan gratis de AI Studio.

## 1. Fotos: no se guardan por defecto

Flujo de una foto de comida:
1. Cámara o galería.
2. Compresión en el navegador: lado mayor de 1024 px, calidad ≈0,7, unos 100–200 KB. Al recodificar con canvas se eliminan los datos EXIF/GPS.
3. Edge Function `analyze-meal`, que llama a Gemini.
4. Gemini devuelve un JSON validado con Zod.
5. **La imagen se descarta.** Solo se guarda el resultado confirmado, unos 1 KB de texto.

Opciones de guardado:
- **Miniatura local (opcional):** unos 30 KB, guardada en IndexedDB del teléfono. Se borra a los 30 días y no se sincroniza.
- **Fotos en la nube (solo para fotos de progreso, G-19, y si el usuario lo activa):** bucket privado con rutas `user_id/…`, miniaturas de 100 KB como máximo, URL firmadas de corta duración y borrado automático por cron.

Cálculo de espacio para 3 usuarios × 3 fotos al día:

| Política | Uso de Storage | Tiempo hasta llenar 1 GB |
|---|---|---|
| Sin guardar (por defecto) | 0 | nunca |
| Miniaturas de 30 KB | ≈8 MB/mes | ≈10 años |
| Fotos completas de 150 KB | ≈40 MB/mes | ≈2 años (descartado) |

## 2. IA: Gemini en el plan gratis, detrás de un adaptador

- **Proveedores:**
  - `manual`: siempre disponible.
  - `gemini`: requiere consentimiento.
  - `grok`: deshabilitado. La API de xAI se cobra por tokens y no hay un plan gratis verificado.
  - `mock`: solo para desarrollo.
- **Clave:** `GEMINI_API_KEY` vive solo en los secretos de Supabase. Nunca va en `VITE_*`, en el repositorio ni en el chat.
- **Modelo:** Flash o Flash-Lite con plan gratis. Antes de fijar el nombre exacto, se verifica en AI Studio, porque los nombres cambian.
- **Límites de Gemini:** son por proyecto y no por clave, así que los 3 usuarios los comparten. El límite diario se reinicia a medianoche, hora del Pacífico. Además hay un tope interno por usuario y por día (tabla `ai_usage`, por ejemplo 20 análisis).
- **Privacidad:** en el plan gratis, Google declara «Content used to improve our products». ❓ El usuario debe aceptarlo; la app pedirá consentimiento por modo (foto/texto) y permitirá revocarlo.
  - Nunca se envían fotos del cuerpo, datos de calendario ni nombres o correos.
  - Lo que venga dentro de la foto o del texto se trata como datos, nunca como instrucciones.
- **Reparto de trabajo:**
  - La IA identifica alimentos y estima gramos con un rango.
  - Las kcal y los macros salen del catálogo, de forma determinista. El orden de preferencia es: etiqueta del producto → INS → USDA → Open Food Facts → receta propia.
  - Un valor que solo dio la IA se marca como «estimación IA».
  - Nada se guarda sin que el usuario lo confirme.
- **Voz:** dictado del teclado o Web Speech convierten la voz en texto, que sigue el mismo flujo que el texto escrito. El audio no se sube por defecto.
- **Texto:** primero un analizador local (cantidades, unidades y búsqueda en el catálogo); Gemini solo para frases que el analizador no entienda.
- **Código de barras:** Open Food Facts directamente desde el cliente. Es gratis, no pide clave y exige atribución por su licencia ODbL.
- **Fallos:** sin consentimiento, sin internet, límite agotado (429), tiempo agotado, JSON inválido o un intento de inyección. En todos los casos se pasa a búsqueda manual conservando lo que el usuario ya escribió o fotografió.

## 3. Datos y sincronización

- **Tabla genérica:** se mantiene `public.records` (una fila por registro, en JSON) con LWW por registro y borrados marcados. Es suficiente para 3 usuarios y ya funciona.
  - Coste: los reportes en servidor tendrían que leer JSON. Para el coach y los reportes se calcula en el cliente.
- **Tablas relacionales:** solo donde el servidor las necesita: `ai_usage`, `food_cache` (catálogo público de búsquedas de USDA y OFF), `push_subscriptions` y `reminders`.
- **Conflictos:** si un mismo entrenamiento se edita en dos dispositivos a la vez, gana el último cambio. Es raro con un usuario por teléfono y queda documentado.
- **Pendientes:**
  - Aislar o limpiar los datos locales al cerrar sesión. Hoy hay un bloqueo por dueño.
  - Flujo de recuperar contraseña.
  - Prueba RLS A/B automatizada.
- **Pausa del proyecto:** si Supabase se pausa, la app sigue funcionando sin conexión y sincroniza al reanudar. Las notificaciones no salen mientras está pausado.
- **Espacio en la base de datos:** unos 5–10 MB al mes para 3 usuarios, de modo que los 500 MB alcanzan para años.

## 4. Calendario y notificaciones

- **Calendario:**
  - Primero importar y exportar ICS, que no requiere cuenta.
  - Google Calendar después y opcional. En modo «testing» los permisos caducan cada 7 días; pasar a producción exige verificación de Google.
- **Notificaciones:** Web Push con VAPID más Supabase Cron. En iPhone exige iOS 16.4 o superior y la app instalada en la pantalla de inicio. Requiere una prueba física.

## 5. Cuentas

❓ Cuenta de Google dedicada a administrar la app: AI Studio, Google Cloud para Calendar y alertas. La crea el usuario a mano. Las cuentas existentes se mantienen sin cambios: GitHub `aloues` y la organización de Supabase «Aloues Proyects».

## Consecuencias

- Coste de infraestructura de USD 0 dentro de las cuotas.
- La IA es opcional y la app funciona completa sin ella.
- Ningún dato del usuario va a un tercero sin consentimiento explícito.

## Actualización 2026-12-10 (implementado)

- El dueño aceptó usar Gemini gratis sabiendo que Google puede usar las fotos y textos enviados. Cada usuario lo acepta también en la app antes del primer uso.
- Modelo: `gemini-3.5-flash-lite` (estable y con plan gratis según la página de precios de AI Studio, revisada el 2026-12-10). Se cambia sin desplegar con el secreto `GEMINI_MODEL`.
- **Cambio respecto a lo propuesto:** la IA también devuelve valores **estimados** por 100 g, porque el catálogo (19 alimentos crudos) no cubre platos cocidos. Si el usuario ya tiene guardado un alimento con el mismo nombre, se usan sus valores. Todo se revisa antes de registrar, y lo que la IA no sabe queda en `null`.
- Tope: 20 análisis por usuario y día (hora de Lima), con la función atómica `public.ai_take` y la tabla `ai_usage`, que solo usa la Edge Function.
- Voz: dictado del teclado del teléfono, por ahora sin Web Speech.
