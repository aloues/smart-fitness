# 0003 — Código de barras

Fecha: 2026-12-11. Estado: aceptada.

**Contexto.** N-09 pide leer EAN/UPC con la cámara. Safari en iPhone no trae lector propio (`BarcodeDetector`).

**Decisión.**
- Se usa `zxing-wasm` en todos los navegadores: un solo camino que probar. Se sirve con la app y se guarda para usarse sin conexión (≈1 MB más al instalar).
- Los datos vienen de Open Food Facts, directo desde el teléfono y sin clave. Solo se envía el número del código.
- Lo que llega es un borrador: la persona lo compara con la etiqueta antes de guardar. Un valor ausente o imposible queda como desconocido.

**Consecuencias.** Los datos de Open Food Facts tienen licencia ODbL: se enlaza la ficha en la pantalla de revisión y el alimento guarda su origen. Los alimentos quedan en la cuenta de cada persona; si algún día se publica un catálogo común con ellos, hay que revisar las obligaciones de esa licencia.
