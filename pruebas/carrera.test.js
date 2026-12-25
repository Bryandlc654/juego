import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearCarrera } from '../src/juego/simulacion.js';
import { TRAMOS, META_Z, crearMundo } from '../src/juego/nivel1.js';
import { DT } from '../src/juego/fisica.js';

const correr = (k, limite = 180, hasta = () => k.terminada()) => { while (!hasta() && k.t < limite) k.paso(); return k; };

for (let tramo = 1; tramo <= TRAMOS.length; tramo++) {
  test(`el tramo ${tramo} (${TRAMOS[tramo - 1].nombre}) es superable por los 8`, () => {
    const meta = TRAMOS[tramo]?.z ?? META_Z;
    for (const semilla of [3, 21, 57]) {
      const k = crearCarrera({ semilla, auto: true, tramo });
      const cruzado = new Set();
      correr(k, 60, () => {
        for (const c of k.corredores) if (c.z >= meta) cruzado.add(c);
        return cruzado.size === 8;
      });
      assert.equal(cruzado.size, 8, `semilla ${semilla}: ${k.corredores.map((c) => c.z.toFixed(0))}`);
    }
  });
}

test('determinismo: misma semilla, misma carrera', () => {
  const foto = (k) => k.corredores.map((c) => [c.x, c.y, c.z, c.tiempo, c.golpes, c.caidas]);
  const a = crearCarrera({ semilla: 9, auto: true }), b = crearCarrera({ semilla: 9, auto: true });
  for (let i = 0; i < 2400; i++) { a.paso(); b.paso(); }
  assert.deepEqual(foto(a), foto(b));
  const c = correr(crearCarrera({ semilla: 10, auto: true }), 40);
  assert.notDeepEqual(foto(a), foto(c));
});

test('el jugador manual se mueve solo con su mando y los rivales usan la misma física', () => {
  const k = crearCarrera({ semilla: 2, cuenta: 1 });
  for (let i = 0; i < 59; i++) k.paso({ x: 0, z: 1, saltar: false });
  assert.equal(k.jugador.z, 0, 'nadie se mueve durante la cuenta atrás');
  let previo = k.corredores.map((c) => c.z);
  for (let i = 0; i < 1800; i++) {
    k.paso({ x: 0, z: 0, saltar: false });
    k.corredores.forEach((c, j) => { if (!c.penal) assert.ok(Math.abs(c.z - previo[j]) < 0.4, 'sin teletransporte'); });
    previo = k.corredores.map((c) => c.z);
  }
  assert.ok(Math.abs(k.jugador.x - -1.2) < 1.5 && k.jugador.z < 4);
});

test('un tramo no entero o fuera de rango se normaliza sin fallar', () => {
  const decimal = crearCarrera({ semilla: 1, auto: true, tramo: 2.9 });
  assert.ok(decimal.corredores.every((c) => c.z >= TRAMOS[1].z - 1.1 && c.z <= TRAMOS[1].z + 1.7), 'empieza en el tramo 2');
  const enorme = crearCarrera({ semilla: 1, auto: true, tramo: 99 });
  assert.ok(enorme.corredores.every((c) => c.z >= TRAMOS.at(-1).z - 1.1), 'se limita al último tramo');
});

test('los obstáculos son función pura del tiempo', () => {
  const a = crearMundo(), b = crearMundo();
  for (let t = 0; t < 30; t += DT) a.actualizar(t);
  a.actualizar(12.5); b.actualizar(12.5);
  const foto = (m) => [...m.solidos.map((s) => [s.x, s.y]), ...m.peligros.map((p) => [p.x, p.y, p.z])];
  assert.deepEqual(foto(a), foto(b));
});
