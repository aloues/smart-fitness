# Documento de seguridad

Versión: 2026-12-11, borrador. Aprobado por: _pendiente (nombre, firma y fecha del responsable)_.

Este documento cubre lo que pide el art. 47 del reglamento de la Ley 29733 (DS 016-2024-JUS) y ordena los controles según ISO/IEC 27001:2022 y los criterios de SOC 2. **No es una certificación.** ISO 27001 la certifica una entidad acreditada y el informe SOC 2 lo firma un auditor independiente; ambos se pagan y piden meses de evidencias.

## Qué se protege

| Dato | ¿Sensible? | Dónde está | Quién entra | Cuándo se borra |
|---|---|---|---|---|
| Correo y contraseña (guardada como hash) | No | Supabase Auth, São Paulo | La persona; el administrador ve el correo | Al borrar la cuenta |
| Edad, talla, peso, cintura, objetivo | **Sí** | Teléfono y tabla `records` | La persona; el administrador | Al borrar la cuenta |
| Comidas, agua y entrenamientos | **Sí** | Teléfono y tabla `records` | La persona; el administrador | Al borrar la cuenta |
| Agenda | Puede serlo | Teléfono y tabla `records` | La persona; el administrador | Al borrar la cuenta |
| Avisos: dirección del teléfono, hora y título (solo si se activan) | Puede serlo | Tablas `push_subs` y `push_jobs`; el aviso viaja cifrado por Apple, Google, Mozilla o Microsoft | La persona; el administrador | Al apagar los avisos o borrar la cuenta |
| Aceptaciones | No | Teléfono y tabla `consents` | La persona; el administrador | Al borrar la cuenta |
| Uso diario de la IA (un número) | No | Tabla `ai_usage` | Solo la función del servidor; el administrador | Al borrar la cuenta |
| Foto o texto para la IA | Puede serlo | Pasa por Supabase hacia Google; la app no lo guarda | Google, según su plan gratuito | Según Google |

El administrador puede leer la base entera desde el panel de Supabase. Los datos no van cifrados de extremo a extremo.

## Versión de PHP

**No hay PHP.** La app es un conjunto de archivos estáticos en GitHub Pages; el servidor son PostgreSQL y una función en Deno, dentro de Supabase. No hay una versión de PHP que actualizar ni que ocultar. Comprobado el 2026-12-11: `/index.php` responde 404.

## Controles

Estado: ✅ funciona y se comprobó · 🟡 a medias · ❌ falta.

| Control | ISO 27001:2022 | SOC 2 | Estado | Evidencia o lo que falta |
|---|---|---|---|---|
| Cada cuenta lee y escribe solo lo suyo | A.5.15, A.8.3 | CC6.1 | ✅ | RLS en todas las tablas. `scripts/rls.mjs` aplica las migraciones en una base de prueba y ataca como otra cuenta y como visitante, en cada cambio (CI). 2026-12-24, base real: con la identidad de una cuenta se leen sus filas y 0 ajenas, y el visitante no tiene permisos en ninguna tabla |
| Avisos: a dónde puede llamar el servidor | A.8.23, A.8.26 | CC6.6 | 🟡 | La base solo admite direcciones de Apple, Google, Mozilla y Microsoft, 100 avisos por cuenta y enlaces internos. La función exige una clave que nace en Vault. Falta aplicarla en la base real |
| Google Calendar con el permiso mínimo | A.5.15 | CC6.1 | 🟡 | `calendar.app.created`: solo calendarios creados por la app. El permiso dura 1 h y no llega a nuestra base. Falta habilitarlo en Google Cloud |
| Contraseña de 10 caracteres o más y recuperación por correo | A.5.17, A.8.5 | CC6.1 | 🟡 | `Account.tsx`. Falta ponerlo también en el panel de Supabase: hoy solo lo exige la app |
| Rechazo de contraseñas filtradas | A.5.17 | CC6.1 | ❌ | Solo en el plan de pago de Supabase |
| Segundo factor del administrador | A.8.2 | CC6.1 | 🟡 | No comprobado: el dueño debe confirmar que está activo en GitHub, Supabase y Google |
| Altas y bajas | A.5.16, A.5.18 | CC6.2, CC6.3 | 🟡 | Cada persona borra su cuenta desde la app. El registro está abierto a cualquiera: conviene cerrarlo cuando entren los 3 usuarios |
| Secretos fuera del código | A.8.24 | CC6.1 | ✅ | Claves en Supabase Secrets; escaneo y bloqueo de secretos activos en GitHub |
| Cifrado en tránsito | A.8.24 | CC6.7 | ✅ | HTTPS y HSTS de GitHub y Supabase |
| La página solo carga lo propio | A.8.23, A.8.26 | CC6.6 | ✅ | Política de contenido en la página. `e2e/smoke.spec.ts` y `scripts/nube.mjs` comprueban en Chromium y WebKit que no bloquea las pantallas ni la nube. Falta la cámara en un iPhone |
| Protección contra marcos ajenos | A.8.26 | CC6.6 | 🟡 | `main.tsx` no arranca dentro de un marco. GitHub Pages no deja enviar la cabecera, que sería lo más fuerte |
| Límite de uso de la IA | A.8.6 | A1.1 | ✅ | `ai_usage`, sumado en el servidor |
| Cambios revisados y probados | A.8.25, A.8.29, A.8.32 | CC8.1 | 🟡 | CI con pruebas, y no publica si fallan. Falta proteger la rama `main` |
| Dependencias vigiladas | A.8.8, A.8.28 | CC7.1 | ✅ | `npm audit` en CI, Dependabot y acciones fijadas por código. 2026-12-11: 0 avisos en lo que llega al usuario y 4 moderados en herramientas de desarrollo |
| Herramientas de IA auditadas | A.5.19, A.5.21 | CC9.2 | ✅ | [SKILL_AUDIT](SKILL_AUDIT.md) |
| Registro de accesos por 2 años | A.8.15 | CC7.2 | ❌ | El plan gratuito guarda los registros muy poco tiempo. Lo pide el art. 46.3 |
| Copias de respaldo | A.8.13 | A1.2 | 🟡 | El teléfono guarda una copia completa y se puede exportar. El plan gratuito no incluye copias de la base |
| Respuesta a incidentes | A.5.24 a A.5.28 | CC7.3 a CC7.5 | 🟡 | Procedimiento abajo; no se ha ensayado |
| Datos mínimos | A.5.34, A.8.11 | P3.1 | ✅ | Se pide edad y no fecha de nacimiento; no hay analítica; el cuestionario se puede omitir |
| Permiso demostrable | A.5.34 | P2.1 | 🟡 | Tabla `consents`, donde solo se añade ([ADR 0004](../adr/0004-aceptaciones.md)). Aplicada en la base real; falta probarla con una cuenta nueva |
| Borrado de datos | A.8.10 | P4.3 | 🟡 | `delete_my_account()`. Probado en una base de prueba y con `scripts/nube.mjs`, no en la real |

## Accesos y permisos

- **Administrador:** una sola persona, el dueño. Entra a GitHub, Supabase y Google AI Studio con cuentas propias.
- **Usuarios:** solo sus filas, a través de la app.
- **Función `analyze-meal`:** exige sesión válida y usa la clave de Gemini sin mostrarla.
- **Asistentes de IA (Claude y Codex):** trabajan en el equipo del dueño. No aplican migraciones, no publican y no envían datos a terceros sin su permiso.

**Revisión cada 6 meses** (art. 46.1.c). Anotar cada una en la tabla:

1. Supabase: miembros de la organización, usuarios registrados y claves activas.
2. GitHub: colaboradores, claves de despliegue, aplicaciones conectadas y alertas.
3. Google: claves de AI Studio y accesos a la cuenta de administración.
4. Segundo factor activo en las tres.

| Fecha | Quién revisó | Resultado |
|---|---|---|
| _primera: pendiente_ | | |

## Si ocurre un incidente

Un incidente es cualquier acceso, pérdida o exposición de datos que no debía ocurrir: una clave filtrada, una cuenta ajena abierta o una regla de acceso mal puesta. El plazo de 48 horas corre **desde que se conoce**.

1. **Contener (primera hora).** Cambiar la clave afectada en Supabase, Google o GitHub. Cerrar las sesiones. Si hace falta, pausar el proyecto de Supabase: la app sigue funcionando en cada teléfono.
2. **Anotar** qué pasó, cuándo se supo, qué datos y cuántas personas. Guardar los registros de Supabase ese mismo día, porque caducan. Documentarlo es obligatorio aunque se haya resuelto (art. 35).
3. **Avisar antes de 48 horas** (art. 34). Como hay datos sensibles, se asume que corresponde avisar a:
   - la Autoridad Nacional de Protección de Datos Personales;
   - el Centro Nacional de Seguridad Digital;
   - las personas afectadas, en lenguaje simple, con lo que se hizo.
4. **Contenido del aviso:** qué ocurrió, tipo de datos y número de personas, contacto, posibles consecuencias y medidas tomadas.
5. **Corregir y aprender:** arreglar la causa, añadir una prueba que la detecte y apuntarlo aquí.

| Fecha | Qué pasó | A quién se avisó | Causa y arreglo |
|---|---|---|---|
| _ninguno registrado_ | | | |

## Antes de abrirla al público

Hoy es para 3 personas. Para una empresa con clientes faltan, por orden:

1. **Copias de seguridad.** El plan gratis de Supabase no las da. Hoy la copia es la de cada teléfono y «Exportar».
2. **Protección contra robots** en el registro (captcha en Supabase Auth, con Turnstile de Cloudflare) y correo propio para confirmar cuentas.
3. **Contraseñas filtradas** y segundo factor para usuarios.
4. **Alertas** de errores y de uso raro. Hoy los registros solo se miran a mano.
5. **Dominio propio**, con cabeceras de seguridad que GitHub Pages no permite.
6. **Prueba de penetración externa** y verificación de la app por Google.
7. **Inscribir el banco de datos** ante la Autoridad y contrato de tratamiento con cada proveedor.

Los puntos 1 y 3 piden el plan de pago de Supabase; el 5 y el 6 también cuestan.

## Lo que debe hacer el dueño en los paneles

- [ ] Segundo factor en GitHub, Supabase y Google.
- [ ] Supabase → Authentication: contraseña mínima de 10 caracteres.
- [ ] Supabase → Authentication: cerrar los registros nuevos cuando estén las 3 cuentas (también frena cuentas nuevas con Google).
- [ ] Google Cloud → Google Auth Platform → Información de la marca: el correo de asistencia lo ve cualquiera que entre con Google. Usar el de administración, no el personal.
- [ ] GitHub: proteger `main` (pedir CI verde, impedir `force-push`) y activar Dependabot.
- [ ] Aprobar, fechar y firmar este documento.
