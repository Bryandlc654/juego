import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearCuerpo, paso, DT, ALTURA_SALTO } from '../src/juego/fisica.js';
import { crearMundo, TRAMOS, META_Z, REPISAS, AGUAS, POMPA, BARCO, CHORRO } from '../src/juego/nivel2.js';
import { crearCarrera } from '../src/juego/simulacion.js';

const nada = { x: 0, z: 0, saltar: false }, adelante = { x: 0, z: 1, saltar: false };
let reloj = 0;
/** Un paso como en la carrera: obstáculos, estado y física. */
function avanzar(c, m, entrada) {
  reloj += DT; m.actualizar(reloj); m.avanzarEstado(DT); paso(c, entrada, m);
}
const sobre = (m, clase, extra = () => true) => m.solidos.find((s) => s.clase === clase && extra(s));

test('la esponja rebota mucho más que un salto y permite subir a la repisa', () => {
  const m = crearMundo(), c = crearCuerpo(0, 0, 25);
  let rebote = false, alto = 0;
  for (let i = 0; i < 150; i++) {
    avanzar(c, m, adelante);
    if (c.evento === 'rebote') rebote = true;
    if (rebote) alto = Math.max(alto, c.y);
  }
  assert.ok(rebote);
  assert.ok(alto > 0.25 + 3.7 && alto < 0.25 + 4.3, `altura ${alto}`);
  assert.ok(alto > ALTURA_SALTO * 2);
  assert.ok(c.z > REPISAS[0].z0 && c.y >= REPISAS[0].alto - 0.01, `z ${c.z} y ${c.y}`);
});

test('con un salto normal no se sube a la repisa', () => {
  const m = crearMundo();
  m.solidos.filter((s) => s.clase === 'esponja').forEach((s) => { delete s.rebote; });
  const c = crearCuerpo(0, 0, 22);
  for (let i = 0; i < 200; i++) avanzar(c, m, { x: 0, z: 1, saltar: i % 40 === 0 });
  assert.ok(c.z < REPISAS[0].z0 && c.y < REPISAS[0].alto);
});

test('el barco se hunde al pisarlo y vuelve a subir al dejarlo', () => {
  const m = crearMundo(), s = sobre(m, 'barco');
  const c = crearCuerpo(s.x, 0, s.z);
  const cima = () => s.y + s.hy;
  for (let i = 0; i < 60; i++) avanzar(c, m, nada);
  assert.ok(Math.abs(cima() + BARCO.hundir) < 0.1, `tras 1 s: ${cima()}`);
  assert.ok(Math.abs(c.y - cima()) < 0.02, 'el corredor baja con él');
  for (let i = 0; i < 150; i++) { c.z = 80; c.x = 0; c.y = 0; c.apoyo = -1; avanzar(c, m, nada); }
  assert.ok(Math.abs(cima()) < 1e-9, 'vuelve arriba');
  assert.ok(BARCO.fondo > 0.75);
});

test('quedarse demasiado en un barco acaba en el agua y se reaparece', () => {
  const m = crearMundo(), s = sobre(m, 'barco');
  const c = crearCuerpo(s.x, 0, s.z);
  c.tramo = 2;
  for (let i = 0; i < 300 && !c.caidas; i++) avanzar(c, m, nada);
  assert.equal(c.caidas, 1);
  assert.equal(c.z, TRAMOS[2].z);
});

test('la pompa revienta ~0.65 s después de pisarla y reaparece a los ~3 s', () => {
  const m = crearMundo(), s = sobre(m, 'pompa');
  const c = crearCuerpo(s.x, 0, s.z);
  c.tramo = 4;
  let revienta = null, vuelve = null;
  for (let i = 0; i < 360; i++) {
    avanzar(c, m, nada);
    if (revienta === null && s.y < -50) revienta = i * DT;
    else if (revienta !== null && vuelve === null && s.y > -50) vuelve = i * DT;
  }
  assert.ok(Math.abs(revienta - POMPA.aguanta) < 0.05, `revienta ${revienta}`);
  assert.ok(Math.abs(vuelve - revienta - POMPA.vuelve) < 0.05, `vuelve ${vuelve}`);
  assert.equal(c.caidas, 1);
});

test('el chorro avisa antes, empuja de lado y no derriba', () => {
  const m = crearMundo(), e = m.empujes[0];
  let aviso = 0, abierto = 0;
  for (let t = 0; t < CHORRO.ciclo; t += DT) { e.mover(t); if (e.aviso) aviso += DT; if (e.activo) abierto += DT; }
  assert.ok(Math.abs(aviso - CHORRO.aviso) < 0.05 && Math.abs(abierto - CHORRO.abierto) < 0.05);
  const c = crearCuerpo(e.x, 0, e.z);
  e.mover = () => { e.activo = true; };
  for (let i = 0; i < 30; i++) avanzar(c, m, nada);
  assert.ok((c.x - e.x) * Math.sign(e.vx) > 1.8, `empujado ${c.x - e.x}`);
  assert.equal(c.golpes, 0);
  assert.equal(c.aturdido, 0);
  assert.ok(c.suelo && c.z === e.z);
});

test('la pasarela es una ruta firme: se cruza el agua de las pompas sin pompas', () => {
  const m = crearMundo();
  for (const s of m.solidos) if (s.clase === 'pompa') s.y = -100;
  const camino = [[3.4, 221], [4.9, 228], [2, 236], [4.9, 244], [2, 252], [4.9, 260], [3.4, AGUAS[1].z1 + 3]];
  const c = crearCuerpo(3.4, 0, AGUAS[1].z0 - 2);
  let i = 0;
  for (let k = 0; k < 900 && i < camino.length; k++) {
    const [x, z] = camino[i], dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz);
    if (d < 0.6) { i++; continue; }
    reloj += DT; paso(c, { x: dx / d, z: dz / d, saltar: false }, m);
  }
  assert.equal(i, camino.length, `atascado en z ${c.z}`);
  assert.equal(c.caidas, 0);
});

for (let tramo = 1; tramo <= TRAMOS.length; tramo++) {
  test(`nivel 2: el tramo ${tramo} (${TRAMOS[tramo - 1].nombre}) es superable por los 8`, () => {
    const meta = TRAMOS[tramo]?.z ?? META_Z;
    for (const semilla of [3, 21]) {
      const k = crearCarrera({ semilla, auto: true, tramo, nivel: 2 });
      const cruzado = new Set();
      while (cruzado.size < 8 && k.t < 90) {
        k.paso();
        for (const c of k.corredores) if (c.z >= meta) cruzado.add(c);
      }
      assert.equal(cruzado.size, 8, `semilla ${semilla}: ${k.corredores.map((c) => c.z.toFixed(0))}`);
    }
  });
}
