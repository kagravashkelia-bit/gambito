# Gambito — ajedrez con tu propio estilo

App web en JS puro (sin framework en la versión servida): aprende ajedrez con análisis
real de tus partidas (evaluaciones de Lichess), un clon que juega como tú y táctica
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

El análisis usa las evaluaciones de Lichess (`[%eval]` en el PGN, o
`/api/game/export/<id>?evals=true`). Si una partida no trae evaluaciones, se analizan
las jugadas con el motor local incluido en `js/engine.js`.

## Estructura

- `index.html` + `styles.css` + `js/` — la app servida (JS puro).
- `src/` — versión React/TypeScript (Vite) del proyecto.
