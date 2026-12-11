# Componentes

Antes de crear uno nuevo, mira si alguno de estos sirve.

| Componente | Dónde | Para qué |
|---|---|---|
| `Dock` | `src/components/Dock.tsx` | Aviso, sesión en curso, pestañas, «+» y hoja «Registrar» |
| `toast(texto, deshacer?)` | `src/components/Toast.tsx` | Confirmar algo ya hecho y poder revertirlo |
| `Plate` | `src/components/Plate.tsx` | Una comida como disco |
| `MacroLine` | `src/components/Plate.tsx` | Los tres macros con color y nombre |
| `DayBar` | `src/features/Today.tsx` | La barra del día |
| `DayLine` | `src/features/DayLine.tsx` | La línea del día; su orden lo decide `dayLine()` en `src/domain/day.ts` |
| `WeekStrip` | `src/features/WeekStrip.tsx` | Elegir día y ver cuáles se entrenó |
| `TrendChart`, `BarChart` | `src/components/Charts.tsx` | Gráficos de Progreso |

Clases comunes de `src/index.css`: `.card`, `.btn` (`primary`, `ghost`, `danger`, `block`), `.icon-btn.lleno`, `.field`, `.paso` (− valor +), `.hoja` (diálogo inferior nativo), `.panel` (acciones al pie), `.sigue` (bloque invertido), `.notice`.

Capturas de todo: `node scripts/capture.mjs <carpeta> <ancho> <claro|oscuro> <chromium|webkit>`. Con `SIN_SESION=1` se ve sin una sesión en curso.
