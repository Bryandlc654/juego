import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearCarrera } from '../src/juego/simulacion.js';

const JUGADORES = [
  { id: 'a', nombre: 'Ana', personaje: 'lumo' },
  { id: 'b', nombre: 'Beto', personaje: 'tanko' },
  { id: 'c', nombre: 'Caro', personaje: 'croki' },
  { id: 'd', nombre: 'Dani', personaje: 'chispa' },
];
const nada = { x: 0, z: 0, saltar: false };

test('multijugador: los humanos van primero, con su nombre y personaje, y la IA completa a 8', () => {
  const k = crearCarrera({ semilla: 4, jugadores: JUGADORES.slice(0, 2) });
  assert.equal(k.corredores.length, 8);
  assert.equal(k.jugadores.length, 2);
  const [a, b] = k.corredores;
  assert.deepEqual([a.jugador, a.idJugador, a.nombre, a.personaje, a.ia], [true, 'a', 'Ana', 'lumo', null]);
  assert.deepEqual([b.jugador, b.idJugador, b.nombre, b.personaje, b.ia], [true, 'b', 'Beto', 'tanko', null]);
  for (const c of k.corredores.slice(2)) {
    assert.equal(c.jugador, false);
    assert.ok(c.ia);
    assert.equal(c.indiceJugador, -1);
  }
  assert.deepEqual(k.corredores.slice(2, 4).map((c) => c.nombre), ['Miga', 'Canela']);
  // Los dos humanos salen en la segunda fila, simétricos respecto al centro.
  assert.equal(a.z, 0); assert.equal(b.z, 0);
  assert.ok(Math.abs(a.x + b.x) < 1e-9, `x ${a.x} y ${b.x}`);
});

test('multijugador: cada humano responde solo a su mando', () => {
  const a1 = crearCarrera({ semilla: 4, jugadores: JUGADORES.slice(0, 2) });
  const b1 = crearCarrera({ semilla: 4, jugadores: JUGADORES.slice(0, 2) });
  const adelante = { x: 0, z: 1, saltar: false }, derecha = { x: 1, z: 0, saltar: false };
  for (let i = 0; i < 60; i++) { a1.paso([adelante, derecha]); b1.paso([derecha, adelante]); }
  const [h1, h2] = a1.corredores, [g1, g2] = b1.corredores;
  assert.ok(h1.z > 3 && Math.abs(h1.x - 1.2) < 0.05, `A ${h1.x.toFixed(2)},${h1.z.toFixed(2)}`);
  assert.ok(h2.x - (-1.2) > 2.5 && Math.abs(h2.z) < 0.05, `B ${h2.x.toFixed(2)},${h2.z.toFixed(2)}`);
  // Intercambiar los mandos intercambia los movimientos.
  assert.ok(Math.abs(g2.z - h1.z) < 0.6 && g2.z > 3, `swap ${g2.z.toFixed(2)}`);
  assert.ok(g1.x - 1.2 > 2.2, `swap ${g1.x.toFixed(2)}`);
  // Los rivales IA son independientes de los mandos humanos.
  assert.ok(h1.z > 0 && h2.x > 0);
});

test('multijugador: determinismo con mismos mandos y misma semilla', () => {
  const foto = (k) => k.corredores.map((c) => [c.x, c.y, c.z, c.tiempo, c.golpes, c.caidas]);
  const correr = (k, mando) => { for (let i = 0; i < 600; i++) k.paso(mando); return foto(k); };
  const mando = [{ x: 0, z: 1, saltar: false }, { x: 0.4, z: 0.8, saltar: false }];
  const a = crearCarrera({ semilla: 11, jugadores: JUGADORES.slice(0, 2), cuenta: 0.5 });
  const b = crearCarrera({ semilla: 11, jugadores: JUGADORES.slice(0, 2), cuenta: 0.5 });
  assert.deepEqual(correr(a, mando), correr(b, mando));
  const c = crearCarrera({ semilla: 11, jugadores: JUGADORES.slice(0, 2), cuenta: 0.5 });
  assert.notDeepEqual(correr(c, mando), correr(crearCarrera({ semilla: 11, jugadores: JUGADORES.slice(0, 2), cuenta: 0.5 }), [nada, nada]));
});

test('multijugador: darControlIA hace que un humano desconectado siga avanzando', () => {
  const k = crearCarrera({ semilla: 7, jugadores: JUGADORES.slice(0, 2) });
  const [a, b] = k.corredores;
  k.darControlIA(b, 0.8);
  assert.ok(b.ia);
  assert.equal(b.abandonado, true);
  assert.equal(a.ia, null);
  for (let i = 0; i < 120; i++) k.paso([nada, nada]);
  assert.ok(b.z > 2, `B avanzó hasta z=${b.z.toFixed(1)}`);
  assert.ok(Math.abs(a.z) < 0.5, `A sigue quieto en z=${a.z.toFixed(2)}`);
  k.darControlIA(b); // ya tiene IA: no cambia
  assert.ok(b.ia);
});

test('multijugador: 4 humanos y auto completan el tramo de meta en nivel 2', () => {
  const k = crearCarrera({ semilla: 3, auto: true, nivel: 2, tramo: 7, jugadores: JUGADORES });
  assert.equal(k.jugadores.length, 4);
  while (!k.terminada() && k.t < 30) k.paso();
  assert.ok(k.terminada(), `t=${k.t.toFixed(1)} faltan ${k.corredores.filter((c) => c.tiempo === null).length}`);
  assert.ok(k.corredores.slice(0, 4).every((c) => c.jugador && c.idJugador && c.ia));
});

test('multijugador: un solo humano conectado compite contra 7 IA', () => {
  const k = crearCarrera({ semilla: 5, jugadores: JUGADORES.slice(0, 1) });
  assert.equal(k.jugadores.length, 1);
  assert.equal(k.corredores.length, 8);
  const [humano, ...ia] = k.corredores;
  assert.deepEqual([humano.jugador, humano.idJugador, humano.nombre, humano.personaje, humano.ia], [true, 'a', 'Ana', 'lumo', null]);
  assert.equal(ia.length, 7);
  assert.ok(ia.every((c) => !c.jugador && c.ia));
  assert.deepEqual(ia.map((c) => c.nombre), ['Miga', 'Canela', 'Pipa', 'Grumo', 'Nuez', 'Sorbo', 'Trufa']);
  for (let i = 0; i < 60; i++) k.paso([{ x: 0, z: 1, saltar: false }]);
  assert.ok(humano.z > 3, `el humano avanzó hasta z=${humano.z.toFixed(2)}`);
});

test('multijugador: el modo individual sigue igual (Tú y 7 rivales)', () => {
  const k = crearCarrera({ semilla: 2 });
  assert.equal(k.corredores[0].jugador, true);
  assert.equal(k.corredores[0].nombre, 'Tú');
  assert.equal(k.corredores[0].idJugador, null);
  assert.equal(k.jugador, k.corredores[0]);
  assert.equal(k.jugadores.length, 1);
  assert.ok(k.corredores.slice(1).every((c) => !c.jugador && c.ia));
});
