# Arquitectura

La regla principal es que **la simulación no conoce los gráficos**. La física, los niveles y la IA funcionan sin three.js ni navegador; por eso las pruebas corren carreras completas en Node.

```
entrada.js ──► simulacion.js ──► main.js ──► escena, corredores, cámara, HUD, sonido
                 │  │  │
          fisica.js │  ia.js
              niveles.js ──► nivel1.js, nivel2.js ──► mundo.js
```

## Carpetas

| Ruta | Contenido |
|---|---|
| `index.html`, `visor.html`, `mando.html` | Páginas del juego/anfitrión, del visor y del mando móvil |
| `src/personajes.js` | Carga y anima personajes (datos en `personajes-datos.js`, sin three) |
| `src/visor.js` | Visor de personajes |
| `src/mando.js`, `src/mando.css` | Mando móvil multijugador (palanca, salto, lobby y SSE) |
| `src/juego/` | El juego |
| `servidor/servidor.mjs` | Servidor local sin dependencias: estáticos, API JSON, SSE y salas |
| `herramientas/` | Generador de personajes |
| `public/personajes/` | Modelos `.glb`; en `ligero/`, los de los rivales |
| `pruebas/` | Pruebas automáticas (Node) |
| `e2e/` | Prueba E2E real con navegador headless por CDP |

## Módulos de simulación (sin three.js ni DOM)

| Archivo | Responsabilidad |
|---|---|
| `fisica.js` | Movimiento, salto, suelo, paredes, golpes y reaparición |
| `mundo.js` | Arma el mundo de un nivel: móviles, estado y empujes |
| `nivel1.js`, `nivel2.js` | Recorrido, obstáculos, dificultad y ruta de la IA |
| `niveles.js` | Registro de niveles |
| `ia.js` | Decisiones de los rivales |
| `simulacion.js` | Carrera completa: corredores, tiempos y clasificación; acepta `jugadores` para multijugador local y `darControlIA()` |
| `colocar-etiquetas.js` | Cálculo de la posición de los nombres |

## Módulos de presentación

| Archivo | Responsabilidad |
|---|---|
| `main.js` | Arranque, fases del juego y bucle de dibujo |
| `escenas.js` | Registro del aspecto de cada nivel |
| `escena.js`, `escena2.js` | Mallas del recorrido |
| `decorado.js`, `decorado2.js` | Objetos de fondo |
| `materiales.js` | Materiales y texturas compartidos |
| `corredor.js` | Modelo y animación de cada corredor |
| `camara.js` | Cámara en tercera persona |
| `transparencia.js` | Atenúa lo que tapa al jugador |
| `etiquetas.js`, `hud.js`, `estilo.css` | Nombres, marcador y resultados |
| `qr.js` | Matriz y dibujo del código QR del lobby (`qrcode-generator`) |
| `entrada.js` | Teclado, mouse y táctil |
| `sonido.js`, `confeti.js` | Efectos |

## Coordenadas y tiempo

- La carrera avanza hacia **+Z**; **Y** es la altura. El suelo inicial está en `y = 0`.
- Los personajes miden alrededor de 1,7 unidades, miran hacia +Z y tienen el origen en los pies.
- La física avanza en pasos fijos de 1/60 s. `main.js` acumula el tiempo real e interpola al dibujar.
- Durante la cuenta atrás el tiempo de carrera es negativo.

## Fases

`titulo` → `cuenta` → `carrera` → `resultados`. La fase se guarda en `body[data-fase]`, y el CSS decide qué se ve. La pausa es la clase `pausa` del `body`.

## Mundo de un nivel

`montarMundo()` recibe:

| Campo | Significado |
|---|---|
| `solidos` | Superficies y paredes: `caja` (con `giro` opcional), `disco` y `rampa` |
| `peligros` | Lo que derriba: `esfera` y `capsula` |
| `empujes` | Zonas que arrastran de lado (opcional) |
| `killY(x, z)` | Altura por debajo de la cual se cuenta una caída |
| `punto(cuerpo)` | Dónde reaparece un corredor |

Propiedades opcionales de un sólido:

- `mover(t)`: posición según el tiempo. La plataforma arrastra a quien esté encima.
- `friccion`: menos de 1 resbala.
- `rebote`: velocidad vertical que da al pisarlo.
- `dinamico` con `avanzar(dt)`: su estado depende de quién lo pisa, como los barcos y las pompas.

Un peligro con `inofensivo` a `true` se ve, pero no golpea.

## IA

Cada rival decide entre unas 5 y 12 veces por segundo. Prueba varias direcciones y saltos con la física real, en una copia del mundo, y elige la que más avanza sin caer ni recibir golpes. Devuelve las mismas entradas que un jugador, así que no puede hacer trampas. La función `objetivo()` de cada nivel le indica hacia dónde ir.

El azar usa una semilla: la misma semilla, con las mismas entradas, produce la misma carrera.

## Multijugador local

El anfitrión (pantalla) y los móviles hablan con `servidor/servidor.mjs` por HTTP y SSE:
los móviles envían `POST /api/mando`, el servidor manda instantáneas `entrada` (~30 Hz) al anfitrión,
y el anfitrión publica el `estado` de la carrera (`cuenta`, `carrera`, `resultados`, `lobby`) para los móviles.
`main.js` crea una cámara por humano y dibuja cada cuadrante con `setViewport`/`setScissor` sobre el mismo
`WebGLRenderer`; la sombra se renderiza una sola vez por fotograma. Si un móvil se desconecta, su corredor
pasa a la IA (`darControlIA`) y vuelve al humano si reconecta. Detalles completos en
[multijugador.md](multijugador.md).

## Rendimiento

- El jugador usa el modelo normal (32.000 a 42.000 triángulos) y los rivales el ligero (unos 8.000 a 10.000); en multijugador todos los humanos usan el normal.
- El decorado repetido usa `InstancedMesh`.
- Solo hay una luz con sombra, que sigue al jugador (o al centro de los humanos en multijugador), y la densidad de píxeles se limita a 2.
- Con `?calidad=baja` se desactiva el antialias y la sombra baja a 512×512 y a densidad 1.
- Al cambiar de nivel se liberan las geometrías y los materiales del anterior.
