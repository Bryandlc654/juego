# Jugabilidad y niveles

## La carrera

1. Eliges nivel y corredor, y pulsas **Correr**.
2. Tras la cuenta atrás salen 8 corredores en dos filas. Tú sales en la segunda.
3. Gana quien cruce antes la meta. La tabla de resultados aparece unos 2 segundos después de que llegas.

Todos los corredores tienen las mismas capacidades: el personaje elegido solo cambia el aspecto.

### Multijugador local

- Se juega en la misma Wi-Fi: la pantalla (laptop, PC o TV) abre el juego con `npm run jugar` (o `npm run dev`) y de 1 a 8 móviles entran como mandos escaneando el QR del lobby o abriendo su dirección. Con un solo móvil conectado se juega contra 7 rivales IA.
- Cada jugador elige nombre (máximo 14 caracteres) y personaje. Los humanos ocupan la segunda fila, simétricos desde el centro, y la IA completa hasta 8 corredores.
- Cada humano tiene su propio cuadrante con cámara siguiendo a su personaje y su rótulo (nombre, personaje, puesto y tiempo). En el móvil se ve su puesto, su tiempo, la palanca y el botón **Saltar**.
- Si un móvil se desconecta a mitad de carrera, la IA controla su corredor (se indica «(IA)») para que la carrera pueda terminar; si vuelve antes del final, recupera el control.
- Las carreras multijugador no guardan récord. La pantalla puede pausar con Esc/botón; el giro de cámara no se usa en los cuadrantes.
- En equipos modestos puede añadirse `?calidad=baja` a la URL de la pantalla.

## Reglas

| Regla | Valor |
|---|---|
| Velocidad máxima | 7 unidades/s |
| Salto | 1,7 de alto y unas 4 unidades de largo |
| Margen para saltar tras dejar un borde | 0,1 s |
| Salto pulsado antes de aterrizar | Se recuerda 0,12 s |
| Golpe | Empujón y 0,8 s sin control; inmunidad de 1,8 s contada desde el golpe |
| Caída | Vuelves al punto de control y esperas 1 s |

Cada tramo empieza con un punto de control, que se activa al pisar suelo dentro del tramo. La tecla **R** te devuelve al último y cuenta como caída, con la misma espera.

## Nivel 1 · El Desayuno (308 unidades)

| Tramo | Empieza en z | Qué hay |
|---|---|---|
| Salida | 2 | Mantel a cuadros |
| Tostadas | 14 | Ocho filas con huecos; varias tostadas suben y bajan |
| Naranjas rodantes | 68 | Rampa por la que bajan naranjas en cuatro carriles; derriban |
| Río de leche | 132 | Dos rutas de galletas flotantes, algunas con vaivén |
| Cucharas giratorias | 175 | Cinco cucharas; dos cambian de sentido y avisan con un anillo rojo |
| Mantequilla | 227 | Suelo resbaladizo sin bordes, con terrones de azúcar |
| Meta | 291 | Arco y confeti |

## Nivel 2 · La Hora del Baño (360 unidades)

| Tramo | Empieza en z | Qué hay |
|---|---|---|
| Salida | 2 | Alfombrilla de baño |
| Esponjas | 14 | Rebotan hasta unas 4 unidades para subir a dos repisas |
| Barcos y bandejas | 80 | Dos rutas; se hunden al pisarlos y vuelven a subir |
| Chorros de ducha | 154 | Avisan y luego empujan de lado, sin derribar |
| Pompas de jabón | 213 | Izquierda: pompas rápidas que revientan. Derecha: pasarela firme con barreras |
| Cepillos rodantes | 276 | Unos cruzan y otros giran; derriban |
| Meta | 342 | Dos cepillos más y arco de toallas |

## Valores de dificultad

Están en el objeto `DIFICULTAD`, al principio de cada nivel.

**`src/juego/nivel1.js`**

| Clave | Valores actuales |
|---|---|
| `tostadas` | `largo` 4; `vaiven` 0,45; `ritmo` 1,8; `extraMoviles`: tostadas adicionales que se mueven, como `[fila, columna]` |
| `naranjas` | `velocidad` 7,2; `separacion` 20; `porCarril` 3; `aviso` 0,8 s |
| `galletas` | `radio` 1,55; `vaiven` 1,35; `ritmo` 1,15 |
| `cucharas` | `factor` 1,18 (velocidad); `invierten`: cuáles cambian de sentido; `medio` 5 s entre cambios; `vuelta` 1 s de frenada; `aviso` 1 s |
| `terronesExtra` | Lista de `[x, z]` |

**`src/juego/nivel2.js`**

| Clave | Valores actuales |
|---|---|
| `barco` | `hundir` 0,52 y `subir` 0,5 (unidades/s); `fondo` 1,1; `largo` 3,2; `vaiven` 1,7 |
| `pompa` | `aguanta` 0,65 s; `vuelve` 3 s; `radio` 1,25 |
| `chorro` | `ciclo` 3 s; `aviso` 0,8 s; `abierto` 1,3 s; `fuerza` 6,5 |
| `cepillos` | `factor` 1,35 (velocidad) |

## Rivales

Se llaman Miga, Canela, Pipa, Grumo, Nuez, Sorbo y Trufa. Usan la misma física y la misma velocidad máxima que el jugador. En cada carrera reciben una habilidad al azar entre 0,35 y 1, que cambia su rapidez de reacción, sus despistes y lo cerca que corren del máximo.

## Datos guardados en el navegador

| Clave de `localStorage` | Contenido |
|---|---|
| `patatrote.mejor1.v2`, `patatrote.mejor2.v2` | Mejor tiempo de cada nivel, en segundos |
| `patatrote.mudo` | `1` si el sonido está silenciado |

El sufijo `v2` separa estos récords de los de la versión anterior, que era más fácil.
