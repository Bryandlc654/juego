# Guía de desarrollo

## Ajustar la dificultad

1. Cambia los valores de `DIFICULTAD` en `src/juego/nivel1.js` o `nivel2.js` ([tabla de valores](jugabilidad.md#valores-de-dificultad)).
2. Ejecuta `npm test`.
3. Si cambiaste el nivel 1, `nivel1-regresion.test.js` fallará porque fija sus tiempos exactos. Actualízalos solo si el cambio era intencionado.
4. Si `justicia.test.js` falla, el nivel se volvió injusto: corrige el nivel, no la prueba.
5. Si el cambio es grande, sube la versión de la clave en `mejorTiempo()` (`hud.js`) para no comparar récords distintos.

La habilidad de los rivales se calcula en `simulacion.js` (`0.35 + 0.65 * azar()`). Cambiar las constantes de `fisica.js` afecta a todos los niveles y a la IA.

## Parámetros de prueba en la URL

| Parámetro | Efecto |
|---|---|
| `?nivel=2` | Abre ese nivel |
| `?tramo=4` | Empieza en ese tramo (1 a 7), al pulsar Correr |
| `?auto=1` | La IA conduce al jugador y la carrera empieza sola |
| `?t=30` | Adelanta la carrera a ese segundo; necesita `auto` |
| `?semilla=5` | Repite una carrera concreta; necesita `auto` |
| `?calidad=baja` | Menos carga gráfica: sin antialias, sombra 512 y densidad de píxeles 1 (útil en TV/equipos modestos) |
| `?sala=nombre` | Sala multijugador distinta de `patatrote` (también en la URL del móvil) |

Se combinan: `/?nivel=2&auto=1&t=20`. Con `auto` o con un `tramo` mayor que 1 no se guardan récords.

En la consola, `window.__juego` muestra la fase, el nivel, el tiempo, los corredores, el uso de memoria gráfica
y, en multijugador, `modo`, `camaras`, `cuadrantes`, `sala` y `entradas`.

El visor acepta `?p=lumo`, `?anim=correr`, `?todos=1`, `?giro=90` y `?t=0.3` (congela la animación).

## Crear un nivel

1. **Datos:** crea `src/juego/nivel3.js`, sin importar three.js. Exporta un objeto con esta forma:

   ```js
   export const nivel3 = {
     id: 3,
     nombre: 'Nombre del nivel',
     crear: crearMundo,  // devuelve montarMundo({...}), siempre un mundo nuevo
     tramos: TRAMOS,     // [{ nombre, z }], ordenados por z
     metaZ: META_Z,
     objetivo,           // (cuerpo, t, { carril, ruta }, mundoEnsayo, mundoReal) => ({ x, z })
   };
   ```

2. **Registro:** añádelo a `NIVELES` en `niveles.js`.
3. **Aspecto:** crea `escena3.js` y `decorado3.js`, y regístralos en `ESCENAS` (`escenas.js`).
   - El escenario recibe un mundo y devuelve `{ raiz, sincronizar(t, mundo) }`. En el título, `sincronizar` se llama sin `mundo`.
   - El decorado devuelve un objeto de three.js.
4. **Pruebas:** toma como modelo `nivel2.test.js` y `nivel2-carreras.test.js`, y añade el nivel a las reglas de `justicia.test.js`.

El menú y el botón "Siguiente nivel" se actualizan solos.

Ten en cuenta:

- Los puestos de salida están en `z` 0 y 2,6, con `x` entre -3,6 y 3,6: ahí debe haber suelo firme.
- Deja unas 18 unidades de suelo después de la meta, donde esperan los que ya llegaron.
- Los puntos de control deben estar sobre suelo firme y fuera del alcance de los obstáculos.
- El movimiento debe depender solo de `t`. No uses `Math.random()` ni la hora, o la carrera dejará de ser repetible.

**Reglas de justicia:** ningún hueco obligatorio supera el 80 % del alcance del salto; los golpes se ven venir al menos 0,8 s antes; nunca se bloquea todo el ancho; y nadie recibe golpes al reaparecer.

## Personajes

Los modelos se generan por código, sin programas de 3D:

| Archivo de `herramientas/` | Contenido |
|---|---|
| `generar-personajes.mjs` | Cuerpo común, esqueleto y diseño de cada personaje |
| `sdf.mjs` | Formas básicas y conversión a malla |
| `animaciones.mjs` | Las 7 animaciones, compartidas por todos |

**Cambiar uno:** edita sus colores (`traje`, `acento`, `guante`, `zapato`), su `numero` o su función `construir`. Después ejecuta `npm run personajes` y `npm run personajes:ligero`. Los dorsales disponibles son 2, 4, 7 y 9; para otro número, añade sus trazos en `TRAZOS`.

**Añadir uno:**

1. Agrega su entrada a `PERSONAJES` en `generar-personajes.mjs` y ejecuta los dos comandos.
2. Agrégalo a `PERSONAJES` en `src/personajes.js`.
3. Agrega su identificador a `IDS` en `simulacion.js`. Ahí mismo, el reparto entre rivales supone 4 personajes (`% 4`): cámbialo por `% IDS.length`.
4. Revisa el menú y la vitrina del título, pensados para 4.

**Usar uno en código:**

```js
import { crearPersonaje } from './src/personajes.js';

const p = await crearPersonaje('chispa', { ligero: false });
escena.add(p.objeto);
p.animar('correr');
// en cada fotograma, con dt en segundos:
p.actualizar(dt);
```

Animaciones: `reposo`, `correr`, `saltar`, `caer`, `golpe`, `victoria` y `conducir` (esta no se usa en el juego). `saltar` y `golpe` se reproducen una vez; las demás se repiten.

## Pruebas

`npm test` usa el ejecutor incluido en Node.

| Archivo de `pruebas/` | Qué comprueba |
|---|---|
| `fisica.test.js` | Salto, plataformas, paredes, golpes y reaparición |
| `carrera.test.js` | Tramos del nivel 1 superables, carreras repetibles y normalización de `tramo` |
| `carrera-semillas.test.js` | 14 carreras completas del nivel 1 |
| `nivel1-regresion.test.js` | Tiempos exactos del nivel 1 |
| `nivel2.test.js` | Mecánicas propias del nivel 2 |
| `nivel2-carreras.test.js` | Tramos superables y 12 carreras completas del nivel 2 |
| `justicia.test.js` | Las cuatro reglas de justicia |
| `etiquetas.test.js` | Los nombres no se enciman |
| `hud.test.js` | Formato de tiempos |
| `qr.test.js` | El QR se decodifica al enlace del mando |
| `multijugador.test.js` | Varios humanos con mandos independientes, determinismo, control IA y modo individual intacto |
| `servidor.test.js` | Estáticos, API, SSE, aforo, bloqueo en carrera, mandos, salto retenido, desconexión y reconexión |

Para ejecutar solo un archivo: `node --test pruebas/fisica.test.js`.

`npm run e2e` compila y ejecuta una prueba de navegador real (Edge/Chrome headless por CDP, sin dependencias npm):
un anfitrión y cuatro móviles en navegadores/perfiles separados juegan una carrera en el tramo Meta, cubriendo
lobby, edición de nombre/personaje, 4 cuadrantes/cámaras, táctil real (palanca/salto), resultados, vuelta al lobby,
desconexión a IA, reconexión y regresión del modo individual. Necesita tener Edge o Chrome instalado
(o `NAVEGADOR=/ruta`); si no hay GPU, `E2E_SWIFTSHADER=1`.

Las pruebas automáticas no cubren sonido ni el rendimiento en teléfonos físicos: eso hay que revisarlo jugando.

## Publicar

1. Ejecuta `npm run build`.
2. **Solo modo individual:** sube el contenido de `dist/` a cualquier alojamiento de archivos estáticos.
3. **Con multijugador local:** en el equipo anfitrión ejecuta `npm run servidor` (o `npm run jugar`) y abre la
   dirección que indique; los móviles deben estar en la misma Wi-Fi y poder alcanzar el puerto 3000.
   Puedes cambiar el puerto con la variable de entorno `PORT`. En desarrollo, `npm run dev` ya incluye la API
   multijugador en el mismo puerto de Vite (5173) gracias a un plugin de `vite.config.js`.

Si el juego va en una subcarpeta, como `midominio.com/patatrote/`, compila con `npm run build -- --base=/patatrote/`. Abrir `dist/index.html` con doble clic no funciona; para verlo antes de publicar, usa `npx vite preview` (solo individual) o `npm run servidor`.
