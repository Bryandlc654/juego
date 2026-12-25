// En archivo propio para que node --test lo ejecute en paralelo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearCarrera } from '../src/juego/simulacion.js';

const correr = (k, limite = 180) => { while (!k.terminada() && k.t < limite) k.paso(); return k; };

test('carrera completa con 14 semillas: todos llegan (<180 s) y gana entre 45 y 100 s', (t) => {
  for (let semilla = 1; semilla <= 14; semilla++) {
    const k = correr(crearCarrera({ semilla, auto: true }));
    const tiempos = k.clasificacion().map((c) => c.tiempo);
    const sinLlegar = k.corredores.filter((c) => c.tiempo === null).map((c) => `${c.nombre} z=${c.z.toFixed(1)}`);
    assert.deepEqual(sinLlegar, [], `semilla ${semilla}`);
    t.diagnostic(`semilla ${semilla}: ganador ${tiempos[0].toFixed(1)} s, último ${tiempos[7].toFixed(1)} s`);
    assert.ok(tiempos[0] >= 45 && tiempos[0] <= 100, `semilla ${semilla}: ganador ${tiempos[0]}`);
    assert.ok(tiempos[7] < 180);
  }
});
