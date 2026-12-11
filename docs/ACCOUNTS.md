# Cuentas y servicios

Este archivo no contiene secretos. Las claves viven solo en el panel de cada servicio o en Supabase → Edge Functions → Secrets.

| Servicio | Cuenta / recurso | Para qué | Estado |
|---|---|---|---|
| Google (administración) | `smartfitness.admin.pe@gmail.com`, creada por el dueño | AI Studio (Gemini), Google Cloud (Calendar, más adelante), alertas | Creada 2026-12-10 |
| GitHub | `aloues`, repo público `aloues/smart-fitness` | Código, CI y Pages | Activo; `gh` autenticado en el equipo del dueño |
| GitHub Pages | https://aloues.github.io/smart-fitness/ | App publicada (estática) | Activo; se despliega con Actions en cada push a `main` |
| Supabase | Organización «Aloues Proyects» (plan Free) → proyecto `smart-fitness`, ref `kyiusdsmmjcsfmlgkdoq`, región `sa-east-1` | Auth, base `public.records` con RLS y Edge Functions | Activo. Site URL y Redirect URLs configuradas por el dueño (2026-12-10) |
| Supabase (otro proyecto) | Reparte3, en la misma organización | **No es de esta app. No tocarlo** | — |
| Gemini API | AI Studio con la cuenta de administración | Análisis de foto y texto (opcional, con consentimiento) | Activa: la clave está guardada como secreto `GEMINI_API_KEY` en Supabase (comprobado por su respuesta, sin leerla) |
| xAI / Grok | — | — | Deshabilitado: API de pago, sin créditos gratis verificados |
| Open Food Facts | Sin cuenta | Códigos de barras | Uso público; requiere atribución (ODbL) |
| USDA FoodData Central | Clave gratis de api.data.gov, con la cuenta de administración | Búsqueda de alimentos genéricos | Pendiente |

## Límites gratuitos que vigilar

- **Supabase Free:** 500 MB de base de datos, 1 GB de Storage, 5 GB/mes de egress y 2 proyectos gratis por dueño (ambos en uso). Se pausa tras 1 semana sin actividad.
- **Gemini Free:** los límites son por proyecto, se ven en AI Studio y el cupo diario se reinicia a medianoche, hora del Pacífico. Google usa el contenido para mejorar sus productos.
- **Correo de Supabase Auth:** pocos correos por hora. Si hiciera falta, se puede configurar SMTP propio con la cuenta de administración.
