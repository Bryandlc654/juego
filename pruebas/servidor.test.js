import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { crearServidor, limpiarNombre, personajeValido, limpiarSala } from '../servidor/servidor.mjs';

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

function distFalso() {
  const d = mkdtempSync(join(tmpdir(), 'patatrote-dist-'));
  writeFileSync(join(d, 'index.html'), '<h1>Patatrote</h1>');
  writeFileSync(join(d, 'mando.html'), '<h1>Mando</h1>');
  mkdirSync(join(d, 'personajes'));
  writeFileSync(join(d, 'personajes', 'x.glb'), 'glb');
  return d;
}

async function levantar(opciones = {}) {
  const dist = distFalso();
  const s = crearServidor({ dist, tickMs: 15, olvidoMs: 3000, ...opciones });
  await new Promise((ok) => s.server.listen(0, '127.0.0.1', ok));
  const puerto = s.server.address().port;
  return {
    ...s, puerto, base: `http://127.0.0.1:${puerto}`,
    async bajar() { await s.cerrar(); rmSync(dist, { recursive: true, force: true }); },
  };
}

function abrirEventos(url) {
  const ctrl = new AbortController();
  const eventos = [];
  let buffer = '';
  const listo = fetch(url, { signal: ctrl.signal }).then(async (res) => {
    if (!res.ok) throw Object.assign(new Error(`HTTP ${res.status}`), { status: res.status });
    const lector = res.body.getReader(), dec = new TextDecoder();
    (async () => {
      try {
        for (;;) {
          const { value, done } = await lector.read();
          if (done) break;
          buffer += dec.decode(value, { stream: true });
          let i;
          while ((i = buffer.indexOf('\n\n')) >= 0) {
            const bloque = buffer.slice(0, i); buffer = buffer.slice(i + 2);
            let tipo = 'message', datos = '';
            for (const linea of bloque.split('\n')) {
              if (linea.startsWith('event:')) tipo = linea.slice(6).trim();
              else if (linea.startsWith('data:')) datos += linea.slice(5).trim();
            }
            if (datos) { try { eventos.push({ tipo, datos: JSON.parse(datos) }); } catch { /* ping */ } }
          }
        }
      } catch { /* abortado */ }
    })();
    return res;
  });
  listo.catch(() => {});
  return {
    eventos, listo,
    async cerrar() { ctrl.abort(); },
  };
}

async function hasta(fn, ms = 2500, texto = '') {
  const t0 = Date.now();
  for (;;) {
    const v = fn();
    if (v) return v;
    if (Date.now() - t0 > ms) throw new Error(`Timeout: ${texto}`);
    await esperar(8);
  }
}

async function post(base, ruta, cuerpo) {
  return fetch(base + ruta, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) });
}

test('validaciones: nombre, sala y personaje', () => {
  assert.equal(limpiarNombre('  Ana  '), 'Ana');
  assert.equal(limpiarNombre(''), 'Jugador');
  assert.ok(!/[<>]/.test(limpiarNombre('<b>Ana</b>')));
  assert.ok(!/[<>]/.test(limpiarNombre('<script>alert(1)</script>')));
  assert.ok([...limpiarNombre('x'.repeat(50))].length <= 14);
  assert.equal(limpiarSala('sala-1_B'), 'sala-1_B');
  assert.equal(limpiarSala('../etc'), 'patatrote');
  assert.equal(limpiarSala(''), 'patatrote');
  assert.equal(personajeValido('lumo'), 'lumo');
  assert.equal(personajeValido('inexistente'), 'chispa');
});

test('estáticos, info y protección de rutas', async () => {
  const s = await levantar();
  try {
    let r = await fetch(s.base + '/');
    assert.equal(r.status, 200);
    assert.match(await r.text(), /Patatrote/);
    assert.equal(r.headers.get('content-type'), 'text/html; charset=utf-8');
    r = await fetch(s.base + '/mando.html');
    assert.equal(r.status, 200);
    r = await fetch(s.base + '/mando?sala=abc', { redirect: 'manual' });
    assert.equal(r.status, 302);
    assert.equal(r.headers.get('location'), '/mando.html?sala=abc');
    r = await fetch(s.base + '/personajes/x.glb');
    assert.equal(r.headers.get('content-type'), 'model/gltf-binary');
    assert.equal(await r.text(), 'glb');
    r = await fetch(s.base + '/..%2fpackage.json');
    assert.equal(r.status, 403);
    r = await fetch(s.base + '/no-existe.txt');
    assert.equal(r.status, 404);
    r = await fetch(s.base + '/api/info');
    const info = await r.json();
    assert.equal(info.puerto, s.puerto);
    assert.ok(Array.isArray(info.ips));
    assert.equal(info.maxJugadores, 8);
    assert.equal(info.salaPorDefecto, 'patatrote');
    assert.deepEqual(info.personajes, ['chispa', 'croki', 'lumo', 'tanko']);
    r = await fetch(s.base + '/api/info', { method: 'POST', body: '{}' });
    assert.equal(r.status, 404);
    r = await fetch(s.base + '/api/desconocida', { method: 'POST', body: '{}' });
    assert.equal(r.status, 404);
    r = await fetch(s.base + '/api/unirse');
    assert.equal(r.status, 405);
    r = await fetch(s.base + '/api/unirse', { method: 'POST', body: 'no-json' });
    assert.equal(r.status, 400);
  } finally { await s.bajar(); }
});

test('sala: entrar, roster en vivo, edición y saneado de nombre/personaje', async () => {
  const s = await levantar();
  const host = abrirEventos(`${s.base}/api/eventos?sala=prueba&rol=anfitrion`);
  let p1, p2;
  try {
    await hasta(() => host.eventos.find((e) => e.tipo === 'sala')?.datos, 2000, 'sala inicial');
    let r = await post(s.base, '/api/unirse', { sala: 'prueba', nombre: '  Ana  ', personaje: 'lumo' });
    assert.equal(r.status, 200);
    const a = await r.json();
    p1 = a.id;
    assert.equal(a.jugador.nombre, 'Ana');
    assert.equal(a.jugador.personaje, 'lumo');
    const sse1 = abrirEventos(`${s.base}/api/eventos?sala=prueba&rol=jugador&id=${p1}`);
    await sse1.listo;
    await hasta(() => host.eventos.find((e) => e.tipo === 'sala' && e.datos.jugadores.find((j) => j.id === p1 && j.conectado)), 2000, 'p1 conectado');

    r = await post(s.base, '/api/unirse', { sala: 'prueba', nombre: '<b>Beto</b>', personaje: 'inventado' });
    const b = await r.json();
    p2 = b.id;
    assert.ok(!/[<>]/.test(b.jugador.nombre));
    assert.equal(b.jugador.personaje, 'chispa');
    const sse2 = abrirEventos(`${s.base}/api/eventos?sala=prueba&rol=jugador&id=${p2}`);
    await sse2.listo;
    await hasta(() => host.eventos.find((e) => e.tipo === 'sala' && e.datos.jugadores.filter((j) => j.conectado).length === 2), 2000, 'p1 y p2 conectados');

    r = await post(s.base, '/api/jugador', { sala: 'prueba', id: p2, nombre: 'Beto', personaje: 'tanko' });
    assert.equal(r.status, 200);
    assert.deepEqual(await r.json(), { id: p2, nombre: 'Beto', personaje: 'tanko' });
    await hasta(() => host.eventos.find((e) => e.tipo === 'sala' && e.datos.jugadores.find((j) => j.id === p2 && j.nombre === 'Beto' && j.personaje === 'tanko')), 2000, 'update p2');

    r = await post(s.base, '/api/jugador', { sala: 'prueba', id: 'fantasma', nombre: 'X' });
    assert.equal(r.status, 404);
    await sse1.cerrar(); await sse2.cerrar();
  } finally {
    await host.cerrar();
    await s.bajar();
  }
});

test('sala: llena, bloqueo durante carrera, reconexión con id y estado a los mandos', async () => {
  const s = await levantar({ maxJugadores: 2 });
  const host = abrirEventos(`${s.base}/api/eventos?sala=llena&rol=anfitrion`);
  try {
    await host.listo;
    const a = await (await post(s.base, '/api/unirse', { sala: 'llena', nombre: 'Ana', personaje: 'lumo' })).json();
    const b = await (await post(s.base, '/api/unirse', { sala: 'llena', nombre: 'Beto', personaje: 'tanko' })).json();
    let r = await post(s.base, '/api/unirse', { sala: 'llena', nombre: 'Caro', personaje: 'croki' });
    assert.equal(r.status, 409);
    assert.match((await r.json()).error, /llena/i);

    const sseA = abrirEventos(`${s.base}/api/eventos?sala=llena&rol=jugador&id=${a.id}`);
    const sseB = abrirEventos(`${s.base}/api/eventos?sala=llena&rol=jugador&id=${b.id}`);
    await sseA.listo; await sseB.listo;
    await hasta(() => sseA.eventos.find((e) => e.tipo === 'sala' && e.datos.jugadores.filter((j) => j.conectado).length === 2), 2000, 'conectados');

    r = await post(s.base, '/api/anfitrion', { sala: 'llena', accion: 'estado', estado: { fase: 'cuenta', t: -3, jugadores: [] } });
    assert.equal(r.status, 200);
    await hasta(() => sseA.eventos.find((e) => e.tipo === 'estado' && e.datos.fase === 'cuenta'), 2000, 'estado cuenta');

    r = await post(s.base, '/api/unirse', { sala: 'llena', nombre: 'Caro', personaje: 'croki' });
    assert.equal(r.status, 409, 'no se entra nuevo en cuenta/carrera');
    r = await post(s.base, '/api/unirse', { sala: 'llena', id: a.id, nombre: 'Ana', personaje: 'lumo' });
    assert.equal(r.status, 200, 'reconexión con id existente sí se permite');
    assert.equal((await r.json()).id, a.id);

    r = await post(s.base, '/api/anfitrion', { sala: 'llena', accion: 'estado', estado: { fase: 'carrera', t: 12.3, jugadores: [{ id: a.id, puesto: 1, tiempo: null, ia: false }, { id: b.id, puesto: 2, tiempo: 9.5, ia: false }] } });
    assert.equal(r.status, 200);
    const est = await hasta(() => sseB.eventos.find((e) => e.tipo === 'estado' && e.datos.fase === 'carrera' && e.datos.jugadores.length === 2), 2000, 'estado carrera');
    assert.equal(est.datos.jugadores[0].puesto, 1);
    assert.equal(est.datos.jugadores[0].tiempo, null, 'tiempo null no se convierte en 0');
    assert.equal(est.datos.jugadores[1].tiempo, 9.5);

    r = await post(s.base, '/api/jugador', { sala: 'llena', id: a.id, nombre: 'Otro' });
    assert.equal(r.status, 409, 'no se edita en carrera');

    await sseB.cerrar();
    await hasta(() => host.eventos.find((e) => e.tipo === 'sala' && e.datos.jugadores.find((j) => j.id === b.id && !j.conectado)), 2000, 'b desconectado');
    await post(s.base, '/api/anfitrion', { sala: 'llena', accion: 'estado', estado: { fase: 'lobby', t: 0, jugadores: [] } });
    await hasta(() => host.eventos.find((e) => e.tipo === 'sala' && e.datos.fase === 'lobby' && !e.datos.jugadores.some((j) => j.id === b.id)), 2000, 'b limpiado al volver al lobby');
    await sseA.cerrar();
  } finally {
    await host.cerrar();
    await s.bajar();
  }
});

test('mandos: entradas al anfitrión, salto retenido y desconexión a cero', async () => {
  const s = await levantar();
  const host = abrirEventos(`${s.base}/api/eventos?sala=mandos&rol=anfitrion`);
  const jugador = await (await post(s.base, '/api/unirse', { sala: 'mandos', nombre: 'Ana', personaje: 'lumo' })).json();
  const sse = abrirEventos(`${s.base}/api/eventos?sala=mandos&rol=jugador&id=${jugador.id}`);
  try {
    await sse.listo;
    await post(s.base, '/api/anfitrion', { sala: 'mandos', accion: 'estado', estado: { fase: 'carrera', t: 1, jugadores: [] } });
    let r = await post(s.base, '/api/mando', { sala: 'mandos', id: jugador.id, jx: 0.6, jy: -1, saltar: true });
    assert.equal(r.status, 204);
    const indice = host.eventos.length;
    const conSalto = await hasta(() => host.eventos.slice(indice).find((e) => e.tipo === 'entrada' && e.datos.jugadores[jugador.id]?.saltar), 2000, 'entrada con salto');
    assert.equal(conSalto.datos.jugadores[jugador.id].jx, 0.6);
    assert.equal(conSalto.datos.jugadores[jugador.id].jy, -1);
    const idx2 = host.eventos.indexOf(conSalto) + 1;
    await hasta(() => host.eventos.slice(idx2).find((e) => e.tipo === 'entrada' && e.datos.jugadores[jugador.id]?.saltar === false), 2000, 'salto se limpia en la siguiente instantánea');
    await post(s.base, '/api/mando', { sala: 'mandos', id: jugador.id, jx: -0.5, jy: 0, saltar: false });
    await hasta(() => host.eventos.find((e) => e.tipo === 'entrada' && e.datos.jugadores[jugador.id]?.jx === -0.5), 2000, 'nuevo jx');

    r = await post(s.base, '/api/mando', { sala: 'mandos', id: 'nadie', jx: 1 });
    assert.equal(r.status, 404);

    await sse.cerrar();
    await hasta(() => host.eventos.find((e) => e.tipo === 'entrada' && e.datos.jugadores[jugador.id]?.jx === 0), 2000, 'entrada a cero al desconectar');
  } finally {
    await sse.cerrar();
    await host.cerrar();
    await s.bajar();
  }
});

test('desconexión: se marca, se puede reconectar con el mismo id y se olvida tras el tiempo', async () => {
  const s = await levantar({ olvidoMs: 80 });
  const host = abrirEventos(`${s.base}/api/eventos?sala=olvido&rol=anfitrion`);
  try {
    await host.listo;
    const j = await (await post(s.base, '/api/unirse', { sala: 'olvido', nombre: 'Ana', personaje: 'lumo' })).json();
    const sse1 = abrirEventos(`${s.base}/api/eventos?sala=olvido&rol=jugador&id=${j.id}`);
    await sse1.listo;
    await hasta(() => host.eventos.find((e) => e.tipo === 'sala' && e.datos.jugadores.find((x) => x.id === j.id && x.conectado)), 2000, 'conectado');
    await sse1.cerrar();
    await hasta(() => host.eventos.find((e) => e.tipo === 'sala' && e.datos.jugadores.find((x) => x.id === j.id && !x.conectado)), 2000, 'desconectado');
    // reconexión dentro del tiempo de olvido
    const sse2 = abrirEventos(`${s.base}/api/eventos?sala=olvido&rol=jugador&id=${j.id}`);
    await sse2.listo;
    await hasta(() => host.eventos.find((e) => e.tipo === 'sala' && e.datos.jugadores.find((x) => x.id === j.id && x.conectado)), 2000, 'reconectado');
    await sse2.cerrar();
    // ahora se deja pasar el olvido y desaparece del roster
    await hasta(() => host.eventos.find((e) => e.tipo === 'sala' && !e.datos.jugadores.some((x) => x.id === j.id)), 2000, 'jugador olvidado');
    // el SSE de un id inexistente responde 404
    const r404 = await fetch(`${s.base}/api/eventos?sala=olvido&rol=jugador&id=noexiste`);
    assert.equal(r404.status, 404);
    await r404.text();
  } finally {
    await host.cerrar();
    await s.bajar();
  }
});

test('salir elimina al jugador y lo avisa al anfitrión', async () => {
  const s = await levantar();
  const host = abrirEventos(`${s.base}/api/eventos?sala=salir&rol=anfitrion`);
  try {
    await host.listo;
    const j = await (await post(s.base, '/api/unirse', { sala: 'salir', nombre: 'Ana', personaje: 'lumo' })).json();
    const sse = abrirEventos(`${s.base}/api/eventos?sala=salir&rol=jugador&id=${j.id}`);
    await sse.listo;
    await hasta(() => host.eventos.find((e) => e.tipo === 'sala' && e.datos.jugadores.some((x) => x.id === j.id && x.conectado)), 2000, 'conectado');
    const r = await post(s.base, '/api/salir', { sala: 'salir', id: j.id });
    assert.equal(r.status, 204);
    await hasta(() => host.eventos.find((e) => e.tipo === 'sala' && e.datos.fase === 'lobby' && !e.datos.jugadores.some((x) => x.id === j.id)), 2000, 'eliminado');
    await sse.cerrar();
  } finally {
    await host.cerrar();
    await s.bajar();
  }
});
