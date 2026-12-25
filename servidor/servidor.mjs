// Servidor local de Patatrote: sirve dist/ y coordina la sala multijugador por Wi-Fi.
// Sin dependencias externas: HTTP estático + API JSON + SSE (eventos) + POST de mandos.
import { createServer } from 'node:http';
import { createReadStream, existsSync } from 'node:fs';
import { stat } from 'node:fs/promises';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { networkInterfaces } from 'node:os';
import { randomBytes } from 'node:crypto';
import { PERSONAJES } from '../src/personajes-datos.js';

const AQUI = fileURLToPath(new URL('.', import.meta.url));
export const DIST = resolve(AQUI, '../dist');
export const MAX_JUGADORES = 8;
export const SALA_DEFECTO = 'patatrote';
export const OLVIDO_MS = 20000;
const TICK_MS = 33; // ~30 Hz de instantáneas de mandos para el anfitrión
const FASES = new Set(['lobby', 'cuenta', 'carrera', 'resultados']);
const IDS_PERSONAJES = PERSONAJES.map((p) => p.id);

const TIPOS = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.glb': 'model/gltf-binary',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

const limitar = (v, a, b) => Math.max(a, Math.min(b, v));

export function limpiarNombre(valor) {
  const s = [...String(valor ?? '').replace(/[\x00-\x1f\x7f<>]/g, '').trim()].slice(0, 14).join('');
  return s || 'Jugador';
}

export function limpiarSala(valor) {
  const s = String(valor ?? '').trim();
  return /^[a-zA-Z0-9_-]{1,24}$/.test(s) ? s : SALA_DEFECTO;
}

export function personajeValido(valor) {
  return IDS_PERSONAJES.includes(valor) ? valor : IDS_PERSONAJES[0];
}

export function ipsLocales() {
  const lista = [];
  for (const lista2 of Object.values(networkInterfaces())) {
    for (const i of lista2 ?? []) {
      if (i.family === 'IPv4' && !i.internal) lista.push(i.address);
    }
  }
  const rango = (ip) => {
    if (ip.startsWith('192.168.')) return 0;
    if (ip.startsWith('10.')) return 1;
    if (/^172\.(1[6-9]|2\d|3[01])\./.test(ip)) return 2;
    if (ip.startsWith('169.254.')) return 8;
    return 5;
  };
  return [...new Set(lista)].sort((a, b) => rango(a) - rango(b));
}

function json(res, estado, cuerpo) {
  const datos = JSON.stringify(cuerpo);
  res.writeHead(estado, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(datos),
    'Cache-Control': 'no-store',
  });
  res.end(datos);
}

function leerCuerpo(req, maximo = 100000) {
  return new Promise((ok, mal) => {
    let total = 0;
    const trozos = [];
    req.on('data', (c) => {
      total += c.length;
      if (total > maximo) { mal(Object.assign(new Error('Cuerpo demasiado grande'), { estado: 413 })); req.destroy(); return; }
      trozos.push(c);
    });
    req.on('end', () => {
      if (!trozos.length) { ok({}); return; }
      try { ok(JSON.parse(Buffer.concat(trozos).toString('utf8'))); }
      catch { mal(Object.assign(new Error('JSON inválido'), { estado: 400 })); }
    });
    req.on('error', mal);
  });
}

function escribirSSE(res, evento, datos) {
  if (res.writableEnded || res.destroyed) return;
  try { res.write(`event: ${evento}\ndata: ${JSON.stringify(datos)}\n\n`); } catch { /* conexión cerrada */ }
}

/**
 * Crea el núcleo de la API multijugador (salas, SSE, mandos) sin escuchar.
 * Lo usan `crearServidor()` y el plugin de desarrollo de Vite (mismo puerto que la página).
 * Devuelve { salas, atender, cerrar }.
 */
export function crearApi({ maxJugadores = MAX_JUGADORES, olvidoMs = OLVIDO_MS, tickMs = TICK_MS } = {}) {
  const salas = new Map();

  const obtenerSala = (nombre) => {
    if (!salas.has(nombre)) {
      salas.set(nombre, {
        nombre, fase: 'lobby', jugadores: new Map(), entradas: new Map(),
        estado: { fase: 'lobby', t: 0, jugadores: [] }, clientes: new Set(), seq: 0,
      });
    }
    return salas.get(nombre);
  };

  const salaPayload = (sala) => ({
    fase: sala.fase,
    maxJugadores,
    jugadores: [...sala.jugadores.values()].map(({ id, nombre, personaje, conectado }) => ({ id, nombre, personaje, conectado })),
  });

  const paraClientes = (sala, evento, datos, filtro = null) => {
    for (const c of [...sala.clientes]) if (!filtro || filtro(c)) escribirSSE(c.res, evento, datos);
  };
  const broadcastSala = (sala) => paraClientes(sala, 'sala', salaPayload(sala));
  const broadcastEstado = (sala) => paraClientes(sala, 'estado', sala.estado, (c) => c.rol === 'jugador');

  const hayConexion = (sala, id) => [...sala.clientes].some((c) => c.rol === 'jugador' && c.id === id);

  function olvidarDesconectado(sala, id) {
    const j = sala.jugadores.get(id);
    if (!j || hayConexion(sala, id)) return;
    clearTimeout(j.timer);
    j.timer = setTimeout(() => {
      const actual = sala.jugadores.get(id);
      if (actual && !hayConexion(sala, id)) {
        sala.jugadores.delete(id);
        sala.entradas.delete(id);
        broadcastSala(sala);
      }
    }, olvidoMs);
    j.timer.unref?.();
  }

  function enviarEstadoAnfitrion(cuerpo) {
    const sala = obtenerSala(limpiarSala(cuerpo.sala));
    const est = cuerpo.estado && typeof cuerpo.estado === 'object' ? cuerpo.estado : {};
    const fase = FASES.has(est.fase) ? est.fase : 'lobby';
    const jugadores = Array.isArray(est.jugadores) ? est.jugadores.slice(0, maxJugadores).map((j) => ({
      id: String(j?.id ?? '').slice(0, 24),
      puesto: Number.isFinite(+j?.puesto) && +j.puesto > 0 ? Math.floor(+j.puesto) : null,
      tiempo: j?.tiempo != null && Number.isFinite(+j.tiempo) ? +j.tiempo : null,
      ia: !!j?.ia,
    })) : [];
    sala.fase = fase;
    sala.estado = { fase, t: Number.isFinite(+est.t) ? Math.max(0, +est.t) : 0, jugadores };
    if (fase !== 'carrera') sala.entradas.clear();
    if (fase === 'lobby') {
      // Al volver al lobby se van los móviles que ya no están conectados.
      for (const [id, j] of [...sala.jugadores]) {
        if (!j.conectado) {
          clearTimeout(j.timer);
          sala.jugadores.delete(id);
          sala.entradas.delete(id);
        }
      }
    }
    broadcastEstado(sala);
    broadcastSala(sala);
    return { ok: true };
  }

  function manejarUnirse(cuerpo, res) {
    const sala = obtenerSala(limpiarSala(cuerpo.sala));
    let jugador = typeof cuerpo.id === 'string' ? sala.jugadores.get(cuerpo.id) : null;
    if (!jugador) {
      if (sala.fase !== 'lobby') { json(res, 409, { error: 'La carrera está en curso. Espera a que vuelva el lobby.' }); return; }
      if (sala.jugadores.size >= maxJugadores) { json(res, 409, { error: `La sala está llena (${maxJugadores} jugadores).` }); return; }
      let id;
      do { id = randomBytes(5).toString('hex'); } while (sala.jugadores.has(id));
      jugador = { id, nombre: limpiarNombre(cuerpo.nombre), personaje: personajeValido(cuerpo.personaje), conectado: false, timer: null };
      sala.jugadores.set(id, jugador);
    } else {
      if (sala.fase === 'lobby') {
        if (cuerpo.nombre !== undefined) jugador.nombre = limpiarNombre(cuerpo.nombre);
        if (cuerpo.personaje !== undefined) jugador.personaje = personajeValido(cuerpo.personaje);
      }
      clearTimeout(jugador.timer); jugador.timer = null;
    }
    json(res, 200, {
      id: jugador.id,
      jugador: { id: jugador.id, nombre: jugador.nombre, personaje: jugador.personaje, conectado: jugador.conectado },
      sala: salaPayload(sala), estado: sala.estado,
    });
    broadcastSala(sala);
  }

  function manejarJugador(cuerpo, res) {
    const sala = obtenerSala(limpiarSala(cuerpo.sala));
    const jugador = sala.jugadores.get(cuerpo.id);
    if (!jugador) { json(res, 404, { error: 'Jugador no encontrado' }); return; }
    if (sala.fase !== 'lobby') { json(res, 409, { error: 'Solo se puede cambiar en el lobby' }); return; }
    if (cuerpo.nombre !== undefined) jugador.nombre = limpiarNombre(cuerpo.nombre);
    if (cuerpo.personaje !== undefined) jugador.personaje = personajeValido(cuerpo.personaje);
    broadcastSala(sala);
    json(res, 200, { id: jugador.id, nombre: jugador.nombre, personaje: jugador.personaje });
  }

  function manejarMando(cuerpo, res) {
    const sala = obtenerSala(limpiarSala(cuerpo.sala));
    const id = cuerpo.id;
    if (!sala.jugadores.has(id)) { json(res, 404, { error: 'Jugador no encontrado' }); return; }
    const e = sala.entradas.get(id) ?? { jx: 0, jy: 0, saltarPendiente: false };
    if (cuerpo.jx !== undefined) e.jx = limitar(Number.isFinite(+cuerpo.jx) ? +cuerpo.jx : 0, -1, 1);
    if (cuerpo.jy !== undefined) e.jy = limitar(Number.isFinite(+cuerpo.jy) ? +cuerpo.jy : 0, -1, 1);
    if (cuerpo.saltar === true) e.saltarPendiente = true; // se guarda hasta la siguiente instantánea
    sala.entradas.set(id, e);
    res.writeHead(204); res.end();
  }

  function manejarSalir(cuerpo, res) {
    const sala = obtenerSala(limpiarSala(cuerpo.sala));
    const j = sala.jugadores.get(cuerpo.id);
    if (j) {
      clearTimeout(j.timer);
      sala.jugadores.delete(cuerpo.id);
      sala.entradas.delete(cuerpo.id);
      broadcastSala(sala);
    }
    res.writeHead(204); res.end();
  }

  function atenderSSE(req, res, url) {
    const sala = obtenerSala(limpiarSala(url.searchParams.get('sala')));
    const rol = url.searchParams.get('rol') === 'anfitrion' ? 'anfitrion' : 'jugador';
    const id = rol === 'jugador' ? url.searchParams.get('id') : null;
    if (rol === 'jugador' && !sala.jugadores.has(id)) { json(res, 404, { error: 'Jugador no encontrado' }); return; }

    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    res.write('retry: 1500\n\n');
    res.socket?.setNoDelay?.(true);

    const cliente = { res, rol, id };
    sala.clientes.add(cliente);
    let cerrado = false;

    if (rol === 'jugador') {
      const j = sala.jugadores.get(id);
      clearTimeout(j.timer); j.timer = null;
      if (!j.conectado) {
        j.conectado = true;
        escribirSSE(res, 'sala', salaPayload(sala));
        paraClientes(sala, 'sala', salaPayload(sala), (c) => c !== cliente);
      } else {
        escribirSSE(res, 'sala', salaPayload(sala));
      }
      escribirSSE(res, 'estado', sala.estado);
    } else {
      escribirSSE(res, 'sala', salaPayload(sala));
    }

    const limpiar = () => {
      if (cerrado) return;
      cerrado = true;
      sala.clientes.delete(cliente);
      if (rol === 'jugador') {
        const j = sala.jugadores.get(id);
        if (j && !hayConexion(sala, id)) {
          j.conectado = false;
          sala.entradas.set(id, { jx: 0, jy: 0, saltarPendiente: false });
          broadcastSala(sala);
          olvidarDesconectado(sala, id);
        }
      }
    };
    res.on('close', limpiar);
    req.on('close', limpiar);
  }

  /** Atiende una petición de /api/*. Devuelve true si era de la API; false si no. */
  async function atenderApi(req, res, url) {
    const ruta = url.pathname;
    if (!ruta.startsWith('/api/')) return false;
    if (ruta === '/api/info' && req.method === 'GET') {
      json(res, 200, {
        nombre: 'Patatrote', ips: ipsLocales(), puerto: req.socket.localPort ?? null,
        salaPorDefecto: SALA_DEFECTO, maxJugadores, personajes: IDS_PERSONAJES,
      });
      return true;
    }
    if (ruta === '/api/eventos' && req.method === 'GET') { atenderSSE(req, res, url); return true; }
    if (req.method !== 'POST') { json(res, 405, { error: 'Método no permitido' }); return true; }
    const cuerpo = await leerCuerpo(req);
    if (ruta === '/api/unirse') manejarUnirse(cuerpo, res);
    else if (ruta === '/api/jugador') manejarJugador(cuerpo, res);
    else if (ruta === '/api/mando') manejarMando(cuerpo, res);
    else if (ruta === '/api/salir') manejarSalir(cuerpo, res);
    else if (ruta === '/api/anfitrion') json(res, 200, enviarEstadoAnfitrion(cuerpo));
    else json(res, 404, { error: 'API desconocida' });
    return true;
  }

  async function atender(req, res, url) {
    try {
      return await atenderApi(req, res, url);
    } catch (e) {
      if (!res.headersSent) json(res, e.estado ?? 500, { error: e.estado ? e.message : 'Error interno' });
      else { try { res.end(); } catch { /* nada */ } }
      if (!e.estado) console.error(e);
      return true;
    }
  }

  let ticks = 0;
  const intervalo = setInterval(() => {
    ticks++;
    const ping = ticks % 450 === 0; // ~15 s
    for (const sala of salas.values()) {
      if (ping) for (const c of sala.clientes) { if (!c.res.writableEnded) { try { c.res.write(': ping\n\n'); } catch { /* cerrada */ } } }
      const hosts = [...sala.clientes].filter((c) => c.rol === 'anfitrion');
      if (!hosts.length) continue;
      if (sala.fase === 'cuenta' || sala.fase === 'carrera') {
        const snapshot = {};
        for (const id of sala.jugadores.keys()) {
          const e = sala.entradas.get(id) ?? { jx: 0, jy: 0, saltarPendiente: false };
          snapshot[id] = { jx: e.jx, jy: e.jy, saltar: !!e.saltarPendiente };
        }
        const datos = { seq: ++sala.seq, jugadores: snapshot };
        for (const h of hosts) escribirSSE(h.res, 'entrada', datos);
        for (const e of sala.entradas.values()) e.saltarPendiente = false;
      }
    }
  }, tickMs);
  intervalo.unref?.();

  const cerrar = () => {
    clearInterval(intervalo);
    for (const sala of salas.values()) {
      for (const j of sala.jugadores.values()) clearTimeout(j.timer);
      for (const c of sala.clientes) { try { c.res.end(); } catch { /* nada */ } }
      sala.clientes.clear();
    }
  };

  return { salas, atender, cerrar };
}

/**
 * Crea el servidor HTTP completo (sin escuchar): estáticos de `dist/` + API multijugador.
 * Devuelve { server, salas, cerrar }.
 */
export function crearServidor({ dist = DIST, maxJugadores = MAX_JUGADORES, olvidoMs = OLVIDO_MS, tickMs = TICK_MS } = {}) {
  const api = crearApi({ maxJugadores, olvidoMs, tickMs });

  async function servirEstatico(req, res, pathname) {
    if (pathname === '/mando') {
      const q = new URL(req.url, 'http://local').search;
      res.writeHead(302, { Location: `/mando.html${q}` }); res.end(); return;
    }
    let rel;
    try { rel = decodeURIComponent(pathname); } catch { json(res, 400, { error: 'Ruta inválida' }); return; }
    if (rel === '/' || rel === '') rel = '/index.html';
    const ruta = resolve(dist, '.' + rel);
    if (ruta !== dist && !ruta.startsWith(dist + sep)) { json(res, 403, { error: 'Prohibido' }); return; }
    try {
      const info = await stat(ruta);
      if (!info.isFile()) throw new Error('no es archivo');
      const cache = rel.startsWith('/assets/') || rel.startsWith('/personajes/') ? 'public, max-age=3600' : 'no-cache';
      res.writeHead(200, {
        'Content-Type': TIPOS[extname(ruta).toLowerCase()] ?? 'application/octet-stream',
        'Content-Length': info.size,
        'Cache-Control': cache,
      });
      if (req.method === 'HEAD') { res.end(); return; }
      const flujo = createReadStream(ruta);
      flujo.on('error', () => { if (!res.headersSent) json(res, 500, { error: 'Error de lectura' }); else res.destroy(); });
      flujo.pipe(res);
    } catch {
      json(res, 404, { error: 'No encontrado' });
    }
  }

  async function atender(req, res) {
    let url;
    try { url = new URL(req.url, 'http://local'); } catch { json(res, 400, { error: 'URL inválida' }); return; }
    try {
      if (await api.atender(req, res, url)) return;
      if (req.method !== 'GET' && req.method !== 'HEAD') { json(res, 405, { error: 'Método no permitido' }); return; }
      await servirEstatico(req, res, url.pathname);
    } catch (e) {
      if (!res.headersSent) json(res, e.estado ?? 500, { error: e.estado ? e.message : 'Error interno' });
      else { try { res.end(); } catch { /* nada */ } }
      if (!e.estado) console.error(e);
    }
  }

  const server = createServer((req, res) => { atender(req, res); });

  const cerrar = () => new Promise((ok) => {
    api.cerrar();
    server.close(() => ok());
    server.closeAllConnections?.();
  });

  return { server, salas: api.salas, cerrar };
}

const esPrincipal = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (esPrincipal) {
  if (!existsSync(join(DIST, 'index.html'))) {
    console.error('No existe dist/. Compila antes con: npm run build');
    process.exit(1);
  }
  const puerto = Number(process.env.PORT) || 3000;
  const { server } = crearServidor();
  server.on('error', (e) => {
    console.error(e.code === 'EADDRINUSE' ? `El puerto ${puerto} ya está en uso. Prueba con PORT=3001.` : e);
    process.exit(1);
  });
  server.listen(puerto, '0.0.0.0', () => {
    const ips = ipsLocales();
    console.log('\nPatatrote · multijugador local');
    console.log(`  Pantalla:  http://localhost:${puerto}/`);
    if (ips.length) {
      for (const ip of ips) console.log(`  Móviles:   http://${ip}:${puerto}/mando.html?sala=${SALA_DEFECTO}`);
    } else {
      console.log('  No se encontró una IP de Wi-Fi; revisa la conexión de red.');
    }
    console.log('  (Los móviles deben estar en la misma red Wi-Fi que este equipo.)\n');
  });
}
