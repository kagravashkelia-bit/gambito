# Gambito — ajedrez con tu propio estilo

App web en JS puro (sin framework en la versión servida): aprende ajedrez con análisis
real de tus partidas (Stockfish 19 lite en el navegador), un clon que juega como tú y táctica
adaptada a tu nivel.

## Ejecutar

Sirve la carpeta con cualquier servidor estático, por ejemplo:

```bash
python -m http.server 8123
# abre http://127.0.0.1:8123/
```

## Cuentas y Google

- Las cuentas locales (correo + contraseña) e invitados funcionan sin ningún servidor:
  los datos viven en `localStorage` por cuenta.
- **Continuar con Google** usa Firebase Authentication (`signInWithPopup`): al pulsar el
  botón se abre directamente la ventana de cuentas de Google. La configuración del
  proyecto vive en [`js/google-config.js`](js/google-config.js).

## Análisis de partidas

El análisis lo hace **Stockfish 19 lite** (WebAssembly, en un Worker: `js/engine/`),
siempre en el navegador y a la profundidad que elijas en el selector (14 a 30; por
defecto 18). Una sola búsqueda por posición (`go depth <n>`): de ella salen la
evaluación, la mejor jugada y su línea principal; la clasificación, la precisión y
el CPL se calculan por caída de probabilidad de victoria, estilo Lichess. La
profundidad elegida se recuerda entre visitas y queda guardada con cada análisis.
Ojo: a profundidades altas una partida puede tardar varios minutos; el análisis es
cancelable en cualquier momento.

Los binarios de Stockfish (`stockfish-19-lite-single.js/.wasm`, monohilo a propósito:
el multihilo exige cabeceras COOP/COEP que un hosting estático como GitHub Pages no
puede enviar) vienen tal cual del paquete npm `stockfish@19.0.2`; procedencia, hashes
y licencia GPLv3 en [`js/engine/NOTICE.txt`](js/engine/NOTICE.txt).

## Estructura

- `index.html` + `styles.css` + `js/` — la app servida (JS puro); `js/engine/` lleva el
  Worker WASM de Stockfish 19 lite del análisis.
- `src/` — versión React/TypeScript (Vite) del proyecto.
