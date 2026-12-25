# Multijugador local por Wi-Fi

Varios jugadores usan sus móviles como mando y una laptop, PC o TV como pantalla.
Todo ocurre en la misma red local: el equipo anfitrión ejecuta un pequeño servidor
incluido en el proyecto (sin dependencias externas) que sirve el juego y coordina la sala.

## Cómo se juega

1. En el equipo que hará de pantalla ejecuta `npm run jugar` (compila y levanta el servidor en el puerto 3000) o, en desarrollo, `npm run dev` (Vite en el puerto 5173 con la API multijugador integrada por un plugin).
2. Abre en ese equipo `http://localhost:3000` (o `http://localhost:5173` con `npm run dev`) y pulsa **Jugar con móviles**.
3. El lobby muestra un **código QR** y la dirección `http://IP:PUERTO/mando.html?sala=patatrote`.
   Cada jugador escanea el QR con la cámara de su móvil (conectado a la misma Wi-Fi) o abre la dirección a mano.
   Si el equipo tiene varias IPs de red, aparecen chips para elegir cuál codifica el QR.
4. En el móvil cada uno escribe su nombre, elige personaje y pulsa **Entrar a la partida**.
   Ya en la sala puede cambiar nombre o personaje; el lobby de la pantalla se actualiza en vivo.
5. Con **1 a 8 jugadores** conectados se pulsa **Iniciar carrera** (con un solo móvil, ese jugador compite contra 7 rivales IA en una sola vista a pantalla completa).
   - En la pantalla aparece un cuadrante por jugador (2 en dos mitades, 3 en 2+1, 4 en 2x2, etc.), cada uno con su propia cámara siguiendo a su personaje, más su rótulo con nombre, personaje, puesto y tiempo.
   - En el móvil aparecen la palanca, el botón **Saltar** y el marcador (puesto y tiempo).
   - Los humanos salen en la segunda fila y la IA completa hasta los 8 corredores de siempre.
6. Al terminar todos los humanos se muestran los resultados. **Otra vez** repite con los conectados,
   **Siguiente nivel** pasa al otro escenario y **Volver al lobby** deja a todos en la sala
   (los móviles vuelven solos a la pantalla de espera).

No hace falta escanear códigos QR ni instalar apps: es una página web normal.

## Reglas específicas del multijugador

- Duración máxima de nombre: 14 caracteres; se limpian caracteres de control y `<>`.
- Si un móvil se desconecta durante la carrera, la IA toma su corredor (el rótulo lo marca como «(IA)»)
  para que la carrera no se quede parada. Si vuelve a entrar antes de que termine, recupera el control.
- Las carreras multijugador no guardan récords.
- La cámara de cada cuadrante mira siempre hacia delante (no se gira arrastrando como en el modo individual).
- Si un móvil entra con la carrera ya empezada, el servidor lo rechaza con un aviso hasta que vuelva el lobby.
- Con `?calidad=baja` (en la pantalla) se reducen sombras, antialias y resolución lógica; útil en equipos modestos o TV antiguas.

## Arquitectura

```
móvil (mando.html + src/mando.js) ──POST /api/mando──► servidor (servidor/servidor.mjs) ──SSE entrada──► pantalla (index.html + main.js)
        ▲                                                    │  ▲                                                      │
        └────────────── SSE sala / estado ◄──────────────────┘  └────────────── POST /api/anfitrion (estado) ◄──────────┘
```

- `servidor/servidor.mjs`: servidor HTTP con Node puro. Sirve `dist/`, expone la API JSON y usa
  Server-Sent Events (SSE) para empujar datos al navegador; no usa dependencias externas.
  `crearApi()` separa la API del servidor estático para que `vite.config.js` la monte también en
  `npm run dev` (en ese caso `/api/info` devuelve el puerto de Vite y el lobby muestra las URLs de red).
- `mando.html`, `src/mando.js`, `src/mando.css`: página del mando móvil. Guarda sesión en
  `localStorage` para reconectar al recargar, muestra la palanca y el salto con eventos pointer/táctiles,
  y envía entradas por `POST /api/mando` como máximo a ~40 Hz (el primer movimiento de cada gesto sale inmediatamente).
  Bloquea el zoom por pinza, doble toque y menú contextual (viewport sin escalado, `touch-action` y `gesture`/`touchmove`/`dblclick`), admite móvil en horizontal con un lobby compacto y scroll vertical de emergencia en pantallas muy bajas.
- `src/juego/main.js`: en modo multijugador abre un `EventSource` como anfitrión, pinta el lobby,
  crea una cámara por humano (`crearCamara`) y dibuja cada cuadrante con `setViewport`/`setScissor`
  sobre el mismo WebGLRenderer. La sombra se actualiza una vez por fotograma.
- `src/juego/simulacion.js`: `crearCarrera({ jugadores })` coloca a los humanos primero y completa
  con IA; `paso()` acepta un array de mandos (uno por humano). `darControlIA()` permite ceder un corredor a la IA.
- `src/juego/transparencia.js`: `actualizarMulti()` evalúa los objetos tapables frente a varias cámaras.
- `src/juego/qr.js`: genera la matriz QR y la dibuja en el `<canvas>` del lobby con `qrcode-generator` (MIT, sin conexión a internet).

### API del servidor

| Método y ruta | Uso |
|---|---|
| `GET /api/info` | IPs locales, puerto, máximo de jugadores y personajes disponibles |
| `POST /api/unirse` | Crea o reconecta un jugador `{ sala, id?, nombre, personaje }` → `{ id, jugador, sala, estado }` |
| `POST /api/jugador` | Cambia nombre o personaje en el lobby `{ sala, id, nombre?, personaje? }` |
| `POST /api/mando` | Envía entrada `{ sala, id, jx, jy, saltar }` (el salto se retiene hasta la siguiente instantánea) |
| `POST /api/salir` | Sale de la sala |
| `POST /api/anfitrion` | El anfitrión publica `{ sala, estado: { fase, t, jugadores } }`; el servidor lo valida y lo reparte |
| `GET /api/eventos?sala&rol=anfitrion` | SSE del anfitrión: `sala` (roster y fase) y `entrada` (instantáneas ~30 Hz con mandos y salto) |
| `GET /api/eventos?sala&rol=jugador&id=` | SSE del móvil: `sala` y `estado` |

Las salas se identifican por un nombre corto (`patatrote` por defecto; `?sala=...`). Los móviles que
pierden la conexión se marcan como desconectados al instante y se olvidan a los 20 s si no vuelven.

## Pruebas

- `pruebas/multijugador.test.js`: simulación con varios humanos (reparto, mandos independientes, determinismo, control IA, modo individual intacto).
- `pruebas/servidor.test.js`: estáticos, API, SSE, saneado de nombres, aforo, bloqueo en carrera, salto retenido, desconexión y reconexión.
- `pruebas/qr.test.js`: el QR generado se decodifica con un lector real (`jsqr`) al enlace exacto del mando.
- `npm run e2e`: compila y lanza un navegador real (Edge/Chrome headless vía CDP) con un anfitrión y **4 móviles en navegadores/perfiles separados**. Comprueba lobby, QR decodificado con lector real, edición de nombre/personaje, zoom bloqueado (pinza real y doble toque), inicio de carrera, 4 cámaras/cuadrantes, movimiento simultáneo real por táctil, desplazamiento lateral y salto independientes, resultados, **Otra vez**, pausa/reanudar, salir al inicio, un móvil que sale y vuelve a entrar, vuelta al lobby, desconexión a IA, reconexión con recuperación de control, **Siguiente nivel** al nivel 2, regresión del modo individual, carrera con **un solo móvil** conectado, y layout del mando en horizontal (844×390) y pantalla muy baja (568×320). Genera capturas en la carpeta temporal que imprime al terminar.
- `E2E_SWIFTSHADER=1` fuerza render por software si el equipo no tiene GPU; `NAVEGADOR=/ruta` permite elegir el ejecutable.
