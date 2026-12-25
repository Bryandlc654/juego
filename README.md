# Patatrote

Juego web 3D de carreras a pie con obstáculos. Compites contra 7 rivales controlados por la computadora en escenarios cotidianos de tamaño gigante. Los personajes, niveles, sonidos e interfaz son originales.

- **Tecnología:** JavaScript (módulos ES), [three.js](https://threejs.org) y Vite. La física y la IA son propias.
- **Niveles:** 1 · El Desayuno, 2 · La Hora del Baño.
- **Corredores:** Chispa (zorro), Croki (rana), Lumo (ajolote) y Tanko (rinoceronte).

## Empezar

Necesitas Node.js 22.12 o superior (el proyecto se ha usado con la versión 24).

```bash
npm install
npm run dev
```

Abre la dirección que aparezca en la terminal, normalmente http://localhost:5173. El visor de personajes está en `/visor.html`.

## Controles

| Acción | Teclado y mouse | Pantalla táctil |
|---|---|---|
| Moverse | WASD o flechas | Palanca |
| Saltar | Espacio | Botón Saltar |
| Girar la cámara | Arrastrar | Arrastrar |
| Volver al punto de control | R | – |
| Pausa | Esc o botón ⏸ | Botón ⏸ |
| Silenciar | M o botón 🔊 | Botón 🔊 |

## Comandos

| Comando | Qué hace |
|---|---|
| `npm run dev` | Servidor de desarrollo |
| `npm run build` | Versión para publicar, en `dist/` |
| `npm test` | Todas las pruebas (alrededor de un minuto) |
| `npm run personajes` | Regenera los modelos `.glb` normales |
| `npm run personajes:ligero` | Regenera los modelos ligeros de los rivales |

## Documentación

- [Jugabilidad y niveles](docs/jugabilidad.md): reglas, tramos y valores de dificultad.
- [Arquitectura](docs/arquitectura.md): cómo está organizado el código.
- [Guía de desarrollo](docs/desarrollo.md): ajustar la dificultad, crear niveles y personajes, probar y publicar.

## Limitaciones conocidas

- No se ha probado en un teléfono físico ni se ha medido el rendimiento en equipos modestos.
- Por debajo de 10 fotogramas por segundo, la carrera va en cámara lenta.
- Las naranjas, cucharas y cepillos pueden tapar al jugador un instante; no se vuelven translúcidos.
- Con muchos corredores juntos, algunos nombres se ocultan para no encimarse.
