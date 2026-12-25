# Patatrote

Juego web 3D de carreras a pie con obstáculos. Compites contra 7 rivales controlados por la computadora en escenarios cotidianos de tamaño gigante. Los personajes, niveles, sonidos e interfaz son originales.

- **Tecnología:** JavaScript (módulos ES), [three.js](https://threejs.org) y Vite. La física y la IA son propias. El multijugador local usa un servidor Node sin dependencias externas.
- **Niveles:** 1 · El Desayuno, 2 · La Hora del Baño.
- **Corredores:** Chispa (zorro), Croki (rana), Lumo (ajolote) y Tanko (rinoceronte).
- **Multijugador local:** de 1 a 8 jugadores con su móvil como mando (por Wi-Fi) y una laptop, PC o TV como pantalla con un cuadrante por jugador.

## Empezar

Necesitas Node.js 22.12 o superior (el proyecto se ha usado con la versión 24).

```bash
npm install
npm run dev
```

Abre la dirección que aparezca en la terminal, normalmente http://localhost:5173. El visor de personajes está en `/visor.html`.

### Multijugador local (móviles como mando)

Puedes jugar de dos formas:

- **En desarrollo:** con `npm run dev` ya funciona. Vite incluye la API multijugador en el mismo puerto (5173) y escucha en la red local; abre `http://localhost:5173` en la pantalla y pulsa **Jugar con móviles**.
- **Compilado (recomendado para jugar):** `npm run jugar` compila y levanta el servidor en el puerto 3000. Abre `http://localhost:3000` en la pantalla (laptop, PC o TV) y pulsa **Jugar con móviles**.

El botón **Jugar con móviles** solo aparece cuando la API está disponible; si abres la pantalla en local sin ella verás una pista con el comando a ejecutar. El lobby muestra un **código QR** para que cada móvil abra el mando al instante con la cámara (y la dirección escrita por si prefieres teclearla, por ejemplo `http://192.168.1.20:3000/mando.html?sala=patatrote`; si hay varias IPs de red se muestran chips para cambiar el QR). Cada jugador elige nombre y personaje; con **1 a 8 conectados** se inicia la carrera (si solo hay un móvil, compite contra 7 rivales IA). Cada humano ve su propio cuadrante con su cámara y su marcador.

Detalles, reglas y arquitectura en [docs/multijugador.md](docs/multijugador.md). El plan gratis de publicación estática solo sirve para el modo individual; el multijugador necesita `npm run servidor` (o `npm run jugar`) en la red local.

## Controles

| Acción | Teclado y mouse | Pantalla táctil |
|---|---|---|
| Moverse | WASD o flechas | Palanca |
| Saltar | Espacio | Botón Saltar |
| Girar la cámara | Arrastrar | Arrastrar |
| Volver al punto de control | R | – |
| Pausa | Esc o botón ⏸ | Botón ⏸ |
| Silenciar | M o botón 🔊 | Botón 🔊 |

En multijugador la pantalla solo recibe los mandos: en el móvil se usa la palanca (arrastrar) y el botón **Saltar**; en la pantalla se puede pausar o silenciar. El mando bloquea el zoom por pinza/doble toque y funciona también con el móvil en horizontal.

## Comandos

| Comando | Qué hace |
|---|---|
| `npm run dev` | Servidor de desarrollo con multijugador local incluido (puerto 5173, escucha en la red local) |
| `npm run build` | Versión para publicar, en `dist/` |
| `npm test` | Pruebas unitarias y de servidor (alrededor de un minuto) |
| `npm run e2e` | Compila y hace una prueba E2E real con navegador headless (anfitrión + 4 móviles) |
| `npm run servidor` | Sirve `dist/` y activa la sala multijugador en el puerto 3000 (antes hay que compilar) |
| `npm run jugar` | Compila y ejecuta el servidor multijugador |
| `npm run personajes` | Regenera los modelos `.glb` normales |
| `npm run personajes:ligero` | Regenera los modelos ligeros de los rivales |

## Documentación

- [Jugabilidad y niveles](docs/jugabilidad.md): reglas, tramos y valores de dificultad.
- [Multijugador local](docs/multijugador.md): cómo jugar por Wi-Fi, API del servidor, arquitectura y E2E.
- [Arquitectura](docs/arquitectura.md): cómo está organizado el código.
- [Guía de desarrollo](docs/desarrollo.md): ajustar la dificultad, crear niveles y personajes, probar y publicar.

## Limitaciones conocidas

- La prueba de navegador real es headless; no se ha jugado aún con teléfonos físicos por Wi-Fi. El servidor usa HTTP y SSE (no WebSockets); si el sistema tiene cortafuegos, hay que permitir el puerto 3000 en la red local.
- El multijugador local requiere `npm run jugar`/`servidor` en la misma red Wi-Fi; no funciona en alojamiento estático ni entre redes distintas.
- En los cuadrantes multijugador la cámara no se gira arrastrando (mira siempre hacia delante) y la única sombra sigue el centro de los humanos, no a cada uno por separado.
- Por debajo de 10 fotogramas por segundo, la carrera va en cámara lenta; con 4 cuadrantes hay más carga gráfica. `?calidad=baja` reduce sombras y antialias.
- Las naranjas, cucharas y cepillos pueden tapar al jugador un instante; no se vuelven translúcidos.
- Con muchos corredores juntos, algunos nombres se ocultan para no encimarse.
