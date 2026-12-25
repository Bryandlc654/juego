// Los tiempos del nivel 1 por semilla solo deben cambiar a propósito.
// Actualizados con la subida de dificultad pedida por el usuario.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearCarrera } from '../src/juego/simulacion.js';

// [ganador, último] en segundos, semillas 1..14
const APROBADO = [[49.0, 59.1], [49.0, 58.5], [48.3, 59.5], [45.2, 66.0], [46.6, 58.0], [48.7, 55.1], [47.1, 57.6], [47.7, 69.5], [47.2, 57.7], [49.1, 64.1], [48.5, 77.4], [49.2, 58.2], [51.0, 80.3], [48.8, 54.7]];

test('nivel 1: tiempos idénticos a los fijados', () => {
  APROBADO.forEach((esperado, i) => {
    const k = crearCarrera({ semilla: i + 1, auto: true });
    while (!k.terminada() && k.t < 180) k.paso();
    const orden = k.clasificacion();
    assert.deepEqual([orden[0], orden[7]].map((c) => +c.tiempo.toFixed(1)), esperado, `semilla ${i + 1}`);
  });
});
