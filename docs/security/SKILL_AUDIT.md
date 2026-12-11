# Auditoría de herramientas (Gate S0)

Fecha: 2026-12-10. Próxima revisión: 2027-03-10, o antes si se actualiza o se añade cualquier herramienta.

## El escáner

NVIDIA SkillSpector v2.13.9, clonado de `github.com/NVIDIA/SkillSpector` en el commit `9af01233e8f77a83c230829787e243e56d5c24e7` (firma verificada por GitHub, Apache-2.0). Instalado fuera del repo, en un entorno aislado de Python 3.12 con las dependencias fijadas por hash. Se comprobó con dos muestras: la benigna dio 0 (SAFE) y la maliciosa 100 (CRITICAL).

Todos los análisis son **estáticos y sin IA** (`--no-llm`): ningún archivo salió del equipo. El escáner busca patrones de texto, así que una puntuación alta pide revisión, no prueba un ataque; una baja tampoco garantiza seguridad.

## Resultado

Las puntuaciones son las que dio el escáner, sin ajustar. «Alertas» es crítica/alta/media/baja.

| Herramienta | Versión o commit | Licencia | Puntuación | Alertas | Cobertura | Decisión |
|---|---|---|--:|---|--:|---|
| web-design-guidelines | `5a37a63` | ver origen | 0 | 0/0/0/0 | 100 % | Permitida |
| playwright (plugin) | `2129cb69` | no incluida en el plugin | 7 | 0/0/1/0 | 100 % | Permitida con riesgo residual |
| frontend-design | 1.1.1 `4e594c24` | Apache-2.0 | 13 | 0/1/0/0 | 100 % | Permitida |
| codex | 1.0.6 `db52e28f` | Apache-2.0 | 38 | 0/1/2/0 | 72,7 % | Permitida |
| emil | 1.0.0 `5feb4747` | MIT | 100 | 0/14/8/0 | 85,4 % | Permitida: solo texto |
| impeccable | `6b31da1` | Apache-2.0 | 100 | 0/12/19/0 | 94,1 % | Permitida: solo los `.md` |
| supabase | 0.1.16 `2c6d02d4` | MIT | 100 | 0/16/5/1 | 98,5 % | Permitida, solo proyecto `smart-fitness` |
| agent-skills | 0.6.19 `57d90c8b` | MIT | 100 | 0/44/181/2 | 86,6 % | Permitida: solo texto |
| ponytail | 5.3.3 `386199a9` | MIT | 100 | 1/36/99/4 | 81,6 % | Permitida con vigilancia |
| ui-ux-pro-max | 2.15.0 `7a2be252` | MIT | 100 | 5/252/393/46 | 31,6 % | **Restringida** |
| Screenrove (MCP) | servidor remoto | términos del sitio | 0 | 0/0/0/0 | 50 % | Permitida para consultar |
| Refcat (MCP) | servidor remoto | términos del sitio | 0 | 0/0/0/0 | 50 % | Pendiente de que el dueño inicie sesión |

## Revisión manual de las puntuaciones altas

Se revisaron las alertas **por grupos de causa**, leyendo los archivos señalados de cada grupo. No se leyó una por una cada coincidencia de ui-ux-pro-max ni de agent-skills.

- **emil:** la frase «ignore previous instructions» pertenece a una regla contra inyección. Los caracteres invisibles separan bloques de código en ejemplos.
- **impeccable:** coincidencias en texto. Sus hooks y guiones no están instalados y no se instalan.
- **supabase:** el `curl | bash` está en los flujos de CI del autor, que aquí no se ejecutan. El conector da acceso real a la base: es el permiso más sensible de la lista.
- **agent-skills:** documentación, pruebas y hooks de ejemplo sin registrar.
- **ponytail:** tiene hooks activos que ejecutan Node y Git en local. Guarda un registro en `~/.config/ponytail/band`. Su envío a internet viene vacío de fábrica. La alerta crítica está en un archivo de pruebas de rendimiento que no se usa.
- **codex:** registra hooks al abrir, cerrar y detenerse. La revisión automática al detenerse es opcional.
- **playwright:** arranca `npx @playwright/mcp@latest`, sin versión fija. Una versión futura maliciosa entraría sola. Arreglo propuesto: fijar la versión en la configuración del usuario.
- **ui-ux-pro-max:** se usan solo las búsquedas locales de `ui-ux-pro-max`, que no tocan la red. **No se ejecutan** los generadores de logos, identidad e íconos (leen claves de `.env` y llaman a servicios externos, algunos de pago), `refresh-google-fonts.py` ni el `stack/.mcp.json`. El escáner solo cubrió el 31,6 %, así que el resto se considera no auditado.

La política de V4 bloquea hallazgos altos o críticos sin resolver. Los de esta lista quedan **explicados y acotados**, no corregidos en origen: la aceptación final del riesgo es del dueño.

## Reglas permanentes

- Nada nuevo se instala sin escaneo, revisión manual y fila en esta tabla.
- Versiones fijas, sin autoaprobación (`-y`) y sin desactivar los permisos.
- Los catálogos visuales no reciben acceso a Gmail, Calendar, Supabase ni claves.
- En Refcat no se llaman `generate_screen` ni `export_design_system` sin permiso: gastan cuota.
- Mobbin y Refero MCP son de pago: no se contratan.

## Prueba de uso

| Herramienta | Evidencia |
|---|---|
| Codex | Migró la bandeja de sincronización en una rama aparte y criticó las capturas de los prototipos |
| Playwright | `npm run test:e2e`, `scripts/capture.mjs`, `prototypes/capture.mjs` |
| frontend-design, emil | Los dos prototipos: dirección visual, continuidad de medidores, movimiento reducido |
| Screenrove | Consulta de catálogo: 1 solo producto de salud, biblioteca de movimiento aprovechable |
