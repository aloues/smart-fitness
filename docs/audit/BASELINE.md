# Línea base antes del rediseño

Fecha: 2026-12-10. Rama `redesign/v4`, creada desde `main` en `b2cb575`.

| Comprobación | Resultado |
|---|---|
| Pruebas | 45 de 45 |
| Tipos, lint y compilación | Correctos |
| E2E | 8 correctas, 2 omitidas: el modo sin conexión no se prueba en WebKit |
| Desborde horizontal a 390 px | Ninguno en 13 rutas, claro y oscuro |
| Tamaño | El JavaScript principal supera 500 kB |

Capturas en `.playwright-mcp/baseline/` (local, con datos inventados). Se repiten con `node scripts/capture.mjs <carpeta> 390 claro chromium`.

## Defectos encontrados

| Defecto | Estado |
|---|---|
| El promedio de nutrición contaba un dato desconocido como 0 | Corregido, con prueba |
| La bandeja de sincronización en `localStorage` podía perder cambios entre pestañas | Corregido: ahora es transaccional en IndexedDB |
| La copia exportada no se podía restaurar | Corregido, con prueba |
| El descanso no se podía pausar ni acortar, y era de 90 s fijos al añadir ejercicios | Corregido, con prueba |
| Los íconos dentro de los anillos están descentrados | Se resuelve en el rediseño |
| El botón «+» tapa «Añadir» en Hoy | Se resuelve en el rediseño |
| La sesión en curso no se ve en Hoy | Se resuelve en el rediseño |
| Los botones de Agenda se parten en dos líneas | Se resuelve en el rediseño |

## Volver atrás

`main` no se ha tocado y sigue siendo lo publicado. La base local pasa de v5 a v6 solo añadiendo una tabla. No se ha probado abrir una base v6 con la versión anterior: antes de publicar conviene exportar una copia desde Ajustes.
