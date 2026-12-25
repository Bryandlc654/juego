import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearCarrera } from '../src/juego/simulacion.js';
import { POMPA } from '../src/juego/nivel2.js';

const correr = (k, limite = 200) => { while (!k.terminada() && k.t < limite) k.paso(); return k; };

test('nivel 2 con 12 semillas: todos llegan (<200 s) y gana entre 50 y 110 s', (t) => {
  let pompas = 0;
  for (let semilla = 1; semilla <= 12; semilla++) {
    const k = crearCarrera({ semilla, auto: true, nivel: 2 });
    while (!k.terminada() && k.t < 200) {
      k.paso();
      pompas += k.mundo.solidos.filter((s) => s.clase === 'pompa' && s.ausente > 0 && s.ausente > POMPA.vuelve - 1 / 60).length;
    }
    const sinLlegar = k.corredores.filter((c) => c.tiempo === null).map((c) => `${c.nombre} z=${c.z.toFixed(1)}`);
    assert.deepEqual(sinLlegar, [], `semilla ${semilla}`);
    const orden = k.clasificacion(), suma = (p) => k.corredores.reduce((a, c) => a + c[p], 0);
    t.diagnostic(`semilla ${semilla}: ganador ${orden[0].tiempo.toFixed(1)} s, último ${orden[7].tiempo.toFixed(1)} s, caídas ${suma('caidas')}, golpes ${suma('golpes')}`);
    assert.ok(orden[0].tiempo >= 50 && orden[0].tiempo <= 110, `semilla ${semilla}: ganador ${orden[0].tiempo}`);
    assert.ok(orden[7].tiempo < 200);
  }
  t.diagnostic(`pompas reventadas en total: ${pompas}`);
  assert.ok(pompas > 50, 'la IA usa la ruta de pompas');
});

test('nivel 2 determinista: misma semilla, misma carrera (incluidos barcos y pompas)', () => {
  const foto = (k) => [
    ...k.corredores.map((c) => [c.x, c.y, c.z, c.tiempo, c.golpes, c.caidas]),
    ...k.mundo.solidos.filter((s) => s.dinamico).map((s) => [s.y, s.cuenta, s.ausente]),
  ];
  const a = correr(crearCarrera({ semilla: 9, auto: true, nivel: 2 }), 45), b = correr(crearCarrera({ semilla: 9, auto: true, nivel: 2 }), 45);
  assert.deepEqual(foto(a), foto(b));
  assert.notDeepEqual(foto(a), foto(correr(crearCarrera({ semilla: 10, auto: true, nivel: 2 }), 45)));
});
