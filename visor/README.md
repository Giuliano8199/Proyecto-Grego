# Visor 3D de propiedades

Modelo recorrible en 3D a partir de un JSON con medidas en metros. Sin build: solo archivos estáticos.

- **Abrir:** servir la carpeta del repo y entrar a `/visor/` (por ejemplo `python3 -m http.server`).
- **Otra propiedad:** copiar `propiedades/ejemplo.json` a `propiedades/<nombre>.json` y abrir `/visor/?p=<nombre>`.
- **Compu:** arrastrar para mirar, W A S D para caminar, Shift para correr.
- **Celular:** joystick para caminar, arrastrar para mirar.
- **Botones:** Caminar, Plano (vista aérea con medidas y m²), Medir (tocar dos puntos), Luces y Brillo.

Formato JSON: `ambientes` (polígono de piso, tipo de piso), `paredes` (segmento a→b con `aberturas`: puerta, arco o ventana).
Three.js r170 va incluido en `vendor/` (licencia MIT).
