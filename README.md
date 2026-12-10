# Smart Fitness

App personal de nutrición, gimnasio y agenda (PWA, móvil primero). Especificación en `docs/MASTER_PROMPT.md`, estado en `docs/STATUS.md`.

## Usar en tu computadora

Requiere Node 22 o superior.

```bash
npm install
npm run dev        # abre http://localhost:5173
```

Para verla en el celular dentro de la misma red Wi-Fi: `npm run dev -- --host` y abre la dirección "Network" que aparece.

## Comandos

| Comando | Qué hace |
|---|---|
| `npm test` | Pruebas |
| `npm run typecheck` | Revisa tipos |
| `npm run lint` | Revisa estilo de código |
| `npm run build` | Genera la versión instalable en `dist/` |
| `npm run preview` | Sirve `dist/` para probarla |

## Instalar en iPhone (cuando esté publicada)

Safari → Compartir → Añadir a pantalla de inicio.

## Datos

Por ahora se guardan solo en el navegador del dispositivo. Usa Ajustes → Exportar para tener una copia.
