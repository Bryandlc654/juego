import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearCuerpo, paso, DT, RADIO, ALTO, INMUNE } from '../src/juego/fisica.js';

const nada = { x: 0, z: 0, saltar: false };
function mundo(solidos = [], peligros = [], killY = -3) {
  solidos.forEach((s, i) => (s.id = i));
  return { solidos, porId: solidos, peligros, killY: () => killY, punto: () => ({ x: 0, y: 0, z: 0 }) };
}
const piso = (extra = {}) => ({ tipo: 'caja', x: 0, y: -0.5, z: 0, hx: 50, hy: 0.5, hz: 50, ...extra });
const pasos = (c, m, entrada, segundos, cada) => {
  for (let i = 0; i < Math.round(segundos / DT); i++) { paso(c, typeof entrada === 'function' ? entrada(i) : entrada, m); cada?.(c, i); }
};

test('acelera rápido hasta unas 7 u/s', () => {
  const c = crearCuerpo(), m = mundo([piso()]);
  pasos(c, m, { x: 0, z: 1 }, 0.2);
  assert.ok(Math.abs(c.vz - 7) < 0.01);
});

test('el salto sube ~1.7 y avanza ~4', () => {
  const c = crearCuerpo(), m = mundo([piso()]);
  pasos(c, m, { x: 0, z: 1 }, 0.5);
  const z0 = c.z;
  let alto = 0, aterriza = null;
  pasos(c, m, (i) => ({ x: 0, z: 1, saltar: i === 0 }), 1, (k) => {
    alto = Math.max(alto, k.y);
    if (aterriza === null && k.evento === 'aterriza') aterriza = k.z - z0;
  });
  assert.ok(Math.abs(alto - 1.7) < 0.08, `altura ${alto}`);
  assert.ok(aterriza > 3.6 && aterriza < 4.4, `longitud ${aterriza}`);
});

test('tiempo de coyote: salta poco después de dejar el borde, no más tarde', () => {
  const salta = (espera) => {
    const c = crearCuerpo(0, 0, 0), m = mundo([piso({ z: -5, hz: 6 })], [], -30);
    let fuera = null, salto = false;
    for (let i = 0; i < 90; i++) {
      if (!c.suelo && fuera === null) fuera = i;
      paso(c, { x: 0, z: 1, saltar: fuera !== null && i === fuera + espera }, m);
      if (c.evento === 'salto') salto = true;
    }
    return salto;
  };
  assert.equal(salta(3), true);
  assert.equal(salta(12), false);
});

test('buffer: la pulsación justo antes de aterrizar salta al tocar suelo', () => {
  const c = crearCuerpo(0, 1, 0), m = mundo([piso()]);
  c.suelo = false;
  let salto = false;
  pasos(c, m, () => ({ x: 0, z: 0, saltar: c.y < 0.45 && c.y > 0.2 }), 0.6, (k) => { if (k.evento === 'salto') salto = true; });
  assert.ok(salto);
});

test('una plataforma móvil arrastra al que está encima', () => {
  const p = piso({ x: 0, hx: 2, hz: 2 }), c = crearCuerpo(), m = mundo([p]);
  c.apoyo = 0;
  for (let i = 0; i < 120; i++) { p.dx = 0.03; p.x += 0.03; p.dy = 0.005; p.y += 0.005; paso(c, nada, m); }
  assert.ok(Math.abs(c.x - p.x) < 0.01, `x ${c.x} vs ${p.x}`);
  assert.ok(Math.abs(c.y - (p.y + p.hy)) < 0.01);
  assert.ok(c.suelo);
});

test('no atraviesa el suelo ni cayendo a máxima velocidad', () => {
  const c = crearCuerpo(0, 20, 0), m = mundo([piso()]);
  c.suelo = false;
  pasos(c, m, nada, 2, (k) => assert.ok(k.y >= 0, `y ${k.y}`));
  assert.equal(c.y, 0);
});

test('no atraviesa paredes, ni giradas, ni saltando contra ellas', () => {
  for (const giro of [0, 0.6]) {
    const pared = { tipo: 'caja', x: 0, y: 2, z: 5, hx: 40, hy: 2, hz: 0.5, giro };
    const c = crearCuerpo(), m = mundo([piso(), pared]);
    pasos(c, m, (i) => ({ x: 0, z: 1, saltar: i % 30 === 0 }), 3, (k) => {
      const lz = k.x * Math.sin(giro) + (k.z - 5) * Math.cos(giro);
      assert.ok(lz <= -0.5 - RADIO + 0.02, `penetra ${lz} (giro ${giro})`);
    });
  }
});

test('no atraviesa un disco ni siquiera empujado por un golpe', () => {
  const c = crearCuerpo(), m = mundo([piso(), { tipo: 'disco', x: 0, y: 1, z: 3, r: 0.45, hy: 1 }]);
  c.vz = 11;
  pasos(c, m, { x: 0, z: 1 }, 1, (k) => assert.ok(Math.hypot(k.x, k.z - 3) >= 0.45 + RADIO - 0.02));
});

test('golpe: empuja, quita el control ~0.8 s y da inmunidad', () => {
  const bola = { tipo: 'esfera', x: 0, y: 0.8, z: 0.6, r: 0.5, vx: 0, vz: -6 };
  const c = crearCuerpo(), m = mundo([piso()], [bola]);
  paso(c, nada, m);
  assert.equal(c.evento, 'golpe');
  assert.ok(c.vz < -5 && c.vy > 0, 'empujón hacia atrás y arriba');
  assert.ok(c.aturdido > 0.7 && c.inmune > 1.7);
  let golpes = 0;
  pasos(c, m, (i) => ({ x: 0, z: 1, saltar: i === 40 }), 0.75, (k) => {
    bola.x = k.x; bola.z = k.z; bola.y = k.y + 0.8; // sigue tocando
    if (k.evento === 'golpe') golpes++;
    assert.ok(k.vz < 0, 'sin control');
    assert.notEqual(k.evento, 'salto');
  });
  assert.equal(golpes, 0);
  pasos(c, m, { x: 0, z: 1 }, INMUNE - 0.75 - 0.1, (k) => { bola.z = k.z + 30; });
  assert.ok(c.vz > 5, 'recupera el control');
  bola.z = c.z; bola.y = c.y + 0.8; bola.x = c.x;
  pasos(c, m, nada, 0.3);
  assert.equal(c.golpes, 2, 'pasada la inmunidad vuelve a golpear');
});

test('cápsula horizontal: golpea de pie y se puede saltar por encima', () => {
  const barra = { tipo: 'capsula', x: -3, y: 0.45, z: 4, x2: 3, z2: 4, r: 0.3, vx: 0, vz: 0 };
  const de_pie = crearCuerpo(), m = mundo([piso()], [barra]);
  pasos(de_pie, m, { x: 0, z: 1 }, 1);
  assert.ok(de_pie.golpes > 0);
  const salta = crearCuerpo();
  pasos(salta, m, () => ({ x: 0, z: 1, saltar: salta.z > 2.3 && salta.z < 2.5 }), 1);
  assert.equal(salta.golpes, 0);
  assert.ok(salta.z > 5);
  assert.ok(ALTO > 1);
});

test('al caer reaparece en el punto de control con ~1 s de penalización', () => {
  const c = crearCuerpo(0, 0, 3), m = mundo([piso({ hz: 4, z: 0 })]);
  let caida = -1, i = 0;
  while (caida < 0 && i < 600) { paso(c, { x: 0, z: 1 }, m); if (c.evento === 'caida') caida = i; i++; }
  assert.ok(caida > 0);
  assert.deepEqual([c.x, c.y, c.z, c.caidas], [0, 0, 0, 1]);
  pasos(c, m, { x: 0, z: 1 }, 0.95);
  assert.equal(c.z, 0, 'inmóvil durante la penalización');
  pasos(c, m, { x: 0, z: 1 }, 0.3);
  assert.ok(c.z > 0.5);
});
