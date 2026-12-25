// Mando para móvil: se une a una sala, elige nombre y personaje, y envía palanca/salto.
import { PERSONAJES } from './personajes-datos.js';

const $ = (id) => document.getElementById(id);
const q = new URLSearchParams(location.search);
const SALA = /^[a-zA-Z0-9_-]{1,24}$/.test(q.get('sala') || '') ? q.get('sala') : 'patatrote';
const CLAVE = `patatrote.mando.${SALA}`;
const PERSONAJE_DEFECTO = PERSONAJES[0].id;
const MAX_NOMBRE = 14;

const formato = (s) => {
  const d = Math.round(Math.max(0, s) * 10);
  return `${Math.floor(d / 600)}:${((d % 600) / 10).toFixed(1).padStart(4, '0')}`;
};
const colorDe = (id) => PERSONAJES.find((p) => p.id === id)?.color ?? PERSONAJES[0].color;

let yo = { id: null, nombre: '', personaje: PERSONAJE_DEFECTO };
let roster = { fase: 'lobby', maxJugadores: 8, jugadores: [] };
let fase = 'lobby';
let enCarrera = false;
let fuente = null;
let ultimoEstado = { fase: 'lobby', t: 0, jugadores: [] };
let enviarTimer = 0, ultimoEnvio = 0;
const joy = { x: 0, y: 0, id: null };
const joystick = $('joystick'), perilla = $('perilla'), botonSaltar = $('saltar'), avisoJuego = $('juego-aviso');

// El móvil es un mando, no una página que se desplace o haga zoom: bloqueamos pinza,
// doble toque y menú contextual (incluido Safari/iOS, que ignora user-scalable=no).
for (const tipo of ['gesturestart', 'gesturechange', 'gestureend']) {
  document.addEventListener(tipo, (e) => e.preventDefault(), { passive: false });
}
document.addEventListener('touchmove', (e) => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
document.addEventListener('dblclick', (e) => e.preventDefault(), { passive: false });
document.addEventListener('contextmenu', (e) => e.preventDefault());

// ---------- Almacenamiento local ----------
function leerGuardado() {
  try { return JSON.parse(localStorage.getItem(CLAVE) || 'null'); } catch { return null; }
}
function guardar() {
  try { localStorage.setItem(CLAVE, JSON.stringify(yo)); } catch { /* sin almacenamiento */ }
}

// ---------- Pantallas ----------
function mostrar(id) {
  for (const p of document.querySelectorAll('.pantalla')) p.hidden = p.id !== id;
}
function mensaje(texto) { $('mensaje').textContent = texto; }

function pintarPersonajes(contenedor, alElegir) {
  contenedor.replaceChildren(...PERSONAJES.map((p) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'personaje'; b.dataset.v = p.id; b.style.setProperty('--c', p.color);
    b.setAttribute('aria-pressed', p.id === yo.personaje);
    const n = document.createElement('b'); n.textContent = p.nombre;
    const e = document.createElement('small'); e.textContent = p.especie;
    b.append(n, e);
    b.addEventListener('click', () => alElegir(p.id));
    return b;
  }));
}
function refrescarPersonajes() {
  for (const c of [$('personajes'), $('sala-personajes')]) {
    for (const b of c.children) b.setAttribute('aria-pressed', b.dataset.v === yo.personaje);
  }
  document.body.style.setProperty('--c', colorDe(yo.personaje));
}

function iniciarFormulario(texto = '') {
  fuente?.close(); fuente = null;
  fase = 'lobby'; enCarrera = false;
  $('juego-aviso').hidden = true;
  mostrar('entrada');
  $('nombre').value = yo.nombre || '';
  pintarPersonajes($('personajes'), (id) => { yo.personaje = id; refrescarPersonajes(); });
  refrescarPersonajes();
  mensaje(texto);
}

// ---------- Entrar / reconectar ----------
async function autoUnir() {
  try {
    const r = await fetch('api/unirse', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sala: SALA, id: yo.id, nombre: yo.nombre || 'Jugador', personaje: yo.personaje }),
    });
    const datos = await r.json().catch(() => ({}));
    if (!r.ok) { yo.id = null; guardar(); iniciarFormulario(datos.error || 'No se pudo reconectar.'); return; }
    yo = { id: datos.id, nombre: datos.jugador.nombre, personaje: datos.jugador.personaje };
    guardar(); entrarASala(datos);
  } catch {
    yo.id = null;
    iniciarFormulario('No se encuentra el servidor del juego. Reintenta cuando esté disponible.');
  }
}

async function unirse() {
  const nombre = ($('nombre').value || '').trim().slice(0, MAX_NOMBRE) || 'Jugador';
  const boton = $('entrar');
  boton.disabled = true; mensaje('Conectando…');
  try {
    const r = await fetch('api/unirse', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sala: SALA, nombre, personaje: yo.personaje }),
    });
    const datos = await r.json().catch(() => ({}));
    if (!r.ok) { mensaje(datos.error || 'No se pudo entrar a la partida.'); return; }
    yo = { id: datos.id, nombre: datos.jugador.nombre, personaje: datos.jugador.personaje };
    guardar(); mensaje(''); entrarASala(datos);
  } catch {
    mensaje('No se encuentra el servidor del juego.');
  } finally {
    boton.disabled = false;
  }
}

function perderSesion(texto) {
  fuente?.close(); fuente = null;
  yo.id = null; guardar();
  iniciarFormulario(texto);
}

function entrarASala(datos) {
  if (datos?.sala) roster = datos.sala;
  if (datos?.estado) ultimoEstado = datos.estado;
  $('sala-nombre').textContent = yo.nombre || 'Jugador';
  $('sala-input').value = yo.nombre || '';
  pintarPersonajes($('sala-personajes'), (id) => {
    if (id === yo.personaje) return;
    yo.personaje = id; guardar(); refrescarPersonajes(); actualizarJugador();
  });
  refrescarPersonajes();
  pintarSala();
  abrirSSE();
  if (ultimoEstado?.fase && ultimoEstado.fase !== 'lobby') aplicarEstado(ultimoEstado);
  else { fase = 'lobby'; mostrar('sala'); }
}

async function actualizarJugador() {
  if (!yo.id) return;
  try {
    const r = await fetch('api/jugador', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sala: SALA, id: yo.id, nombre: yo.nombre || 'Jugador', personaje: yo.personaje }),
    });
    if (!r.ok) return;
    const d = await r.json();
    if (d?.nombre) { yo.nombre = d.nombre; $('sala-nombre').textContent = d.nombre; guardar(); }
  } catch { /* sin conexión momentánea */ }
}

// ---------- SSE ----------
function abrirSSE() {
  fuente?.close();
  const url = `api/eventos?sala=${encodeURIComponent(SALA)}&rol=jugador&id=${encodeURIComponent(yo.id || '')}`;
  const actual = new EventSource(url);
  fuente = actual;
  actual.addEventListener('sala', (ev) => {
    let d; try { d = JSON.parse(ev.data); } catch { return; }
    if (actual !== fuente) return;
    roster = d;
    if (fase === 'lobby') pintarSala();
  });
  actual.addEventListener('estado', (ev) => {
    let d; try { d = JSON.parse(ev.data); } catch { return; }
    if (actual !== fuente) return;
    ultimoEstado = d;
    aplicarEstado(d);
  });
  actual.addEventListener('open', () => { if (actual === fuente && fase === 'lobby') pintarSala(); });
  actual.onerror = () => {
    if (actual !== fuente) return;
    if (actual.readyState === EventSource.CLOSED) perderSesion('La sesión terminó. Vuelve a entrar.');
    else if (fase === 'lobby') $('sala-estado').textContent = 'Sin conexión… reconectando';
  };
}

function pintarSala() {
  const conectados = (roster.jugadores || []).filter((j) => j.conectado).length;
  $('sala-estado').textContent = `Esperando al anfitrión… · ${conectados} jugador${conectados === 1 ? '' : 'es'} en la sala`;
  const lista = $('sala-lista');
  lista.replaceChildren(...(roster.jugadores || []).map((j) => {
    const s = document.createElement('span');
    s.textContent = j.nombre;
    s.style.setProperty('--c', colorDe(j.personaje));
    if (j.id === yo.id) s.classList.add('yo');
    if (!j.conectado) s.classList.add('desconectado');
    return s;
  }));
}

// ---------- Estados de la carrera ----------
function pintarMarcador(mio, est) {
  $('juego-nombre').textContent = yo.nombre || 'Jugador';
  $('juego-puesto').textContent = mio?.puesto ? `${mio.puesto}º de 8` : '—';
  $('juego-tiempo').textContent = formato(mio?.tiempo != null ? mio.tiempo : Math.max(0, est?.t ?? 0));
}

function controlesActivos(activos) {
  joystick.classList.toggle('inactivo', !activos);
  botonSaltar.classList.toggle('inactivo', !activos);
}

function aplicarEstado(est) {
  const nueva = ['lobby', 'cuenta', 'carrera', 'resultados'].includes(est?.fase) ? est.fase : 'lobby';
  const anterior = fase, cambio = nueva !== anterior;
  fase = nueva;
  const mio = (est?.jugadores || []).find((j) => j.id === yo.id);
  if (nueva === 'lobby') {
    if (cambio) {
      enCarrera = false; reiniciarJoy(); controlesActivos(false);
      avisoJuego.hidden = true;
      mostrar('sala'); pintarSala();
    }
    return;
  }
  if (cambio) {
    mostrar('juego');
    if (nueva === 'cuenta') {
      enCarrera = false; reiniciarJoy(); controlesActivos(false);
      avisoJuego.textContent = '¡Prepárate!'; avisoJuego.hidden = false;
    } else if (nueva === 'carrera') {
      enCarrera = true; controlesActivos(true);
      avisoJuego.hidden = true;
    } else { // resultados
      enCarrera = false; reiniciarJoy(); controlesActivos(false);
      avisoJuego.hidden = false;
    }
  }
  if (nueva === 'resultados') {
    avisoJuego.textContent = mio?.puesto
      ? `Puesto ${mio.puesto}º${mio.tiempo != null ? ` · ${formato(mio.tiempo)}` : ''}${mio.ia ? ' (IA)' : ''}`
      : 'Carrera terminada';
  }
  if (nueva === 'cuenta' || nueva === 'carrera' || nueva === 'resultados') pintarMarcador(mio, est);
}

// ---------- Envío de entradas ----------
function enviarAhora(saltar = false) {
  if (!yo.id) return;
  ultimoEnvio = performance.now();
  const cuerpo = JSON.stringify({ sala: SALA, id: yo.id, jx: joy.x, jy: joy.y, saltar });
  fetch('api/mando', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: cuerpo, keepalive: true }).catch(() => {});
}
function programarEnvio(inmediato = false) {
  if (!yo.id) return;
  if (inmediato) {
    if (enviarTimer) { clearTimeout(enviarTimer); enviarTimer = 0; }
    enviarAhora(); return;
  }
  const ahora = performance.now();
  if (ahora - ultimoEnvio >= 25) { // el primer movimiento de cada gesto sale sin esperar al temporizador
    if (enviarTimer) { clearTimeout(enviarTimer); enviarTimer = 0; }
    enviarAhora(); return;
  }
  if (enviarTimer) return;
  enviarTimer = setTimeout(() => { enviarTimer = 0; enviarAhora(); }, Math.max(1, 25 - (ahora - ultimoEnvio)));
}
function enviarNeutral() {
  if (!yo.id) return;
  const cuerpo = JSON.stringify({ sala: SALA, id: yo.id, jx: 0, jy: 0, saltar: false });
  fetch('api/mando', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: cuerpo, keepalive: true }).catch(() => {});
}
function reiniciarJoy() {
  if (enviarTimer) { clearTimeout(enviarTimer); enviarTimer = 0; }
  const moviendo = joy.id !== null || joy.x !== 0 || joy.y !== 0;
  joy.x = 0; joy.y = 0; joy.id = null; perilla.style.transform = '';
  if (moviendo) enviarNeutral();
}

function moverJoy(e) {
  const r = joystick.getBoundingClientRect();
  let x = (e.clientX - (r.left + r.width / 2)) / (r.width / 2);
  let y = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
  const m = Math.hypot(x, y);
  if (m > 1) { x /= m; y /= m; }
  if (Math.abs(x) < 0.12) x = 0;
  if (Math.abs(y) < 0.12) y = 0;
  joy.x = x; joy.y = y;
  perilla.style.transform = `translate(${(x * r.width * 0.28).toFixed(1)}px, ${(y * r.width * 0.28).toFixed(1)}px)`;
  programarEnvio();
}

joystick.addEventListener('pointerdown', (e) => {
  if (!enCarrera) return;
  e.preventDefault();
  joy.id = e.pointerId;
  try { joystick.setPointerCapture(e.pointerId); } catch { /* opcional */ }
  moverJoy(e);
});
joystick.addEventListener('pointermove', (e) => {
  if (joy.id !== e.pointerId) return;
  e.preventDefault();
  moverJoy(e);
});
const soltarJoy = (e) => {
  if (joy.id !== e.pointerId) return;
  joy.id = null; joy.x = 0; joy.y = 0; perilla.style.transform = '';
  programarEnvio(true);
};
for (const tipo of ['pointerup', 'pointercancel', 'lostpointercapture']) joystick.addEventListener(tipo, soltarJoy);

botonSaltar.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  if (!enCarrera) return;
  try { navigator.vibrate?.(12); } catch { /* opcional */ }
  enviarAhora(true);
});
botonSaltar.addEventListener('click', (e) => {
  if (e.detail === 0 && enCarrera) { e.preventDefault(); enviarAhora(true); }
});

// ---------- Eventos de UI ----------
$('nombre').addEventListener('input', () => { yo.nombre = $('nombre').value.trim().slice(0, MAX_NOMBRE); });
$('nombre').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); unirse(); } });
$('entrar').addEventListener('click', () => unirse());
$('sala-input').addEventListener('input', () => {
  yo.nombre = $('sala-input').value.trim().slice(0, MAX_NOMBRE);
  $('sala-nombre').textContent = yo.nombre || 'Jugador';
});
$('sala-input').addEventListener('change', () => {
  if (!yo.nombre) { yo.nombre = 'Jugador'; $('sala-input').value = yo.nombre; $('sala-nombre').textContent = yo.nombre; }
  guardar(); actualizarJugador();
});
$('salir').addEventListener('click', async () => {
  const id = yo.id;
  fuente?.close(); fuente = null;
  if (id) {
    try {
      await fetch('api/salir', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sala: SALA, id }) });
    } catch { /* da igual */ }
  }
  yo.id = null;
  try { localStorage.removeItem(CLAVE); } catch { /* sin almacenamiento */ }
  iniciarFormulario('Has salido de la partida.');
});

document.addEventListener('visibilitychange', () => { if (document.hidden) reiniciarJoy(); });
addEventListener('pagehide', () => {
  if (!yo.id) return;
  try {
    navigator.sendBeacon?.('api/mando', new Blob([JSON.stringify({ sala: SALA, id: yo.id, jx: 0, jy: 0, saltar: false })], { type: 'application/json' }));
  } catch { /* opcional */ }
});

// ---------- Arranque ----------
const guardado = leerGuardado();
if (guardado && typeof guardado === 'object') {
  if (typeof guardado.nombre === 'string') yo.nombre = guardado.nombre.slice(0, MAX_NOMBRE);
  if (PERSONAJES.some((p) => p.id === guardado.personaje)) yo.personaje = guardado.personaje;
  if (typeof guardado.id === 'string' && guardado.id) yo.id = guardado.id;
}
controlesActivos(false);
if (yo.id) autoUnir(); else iniciarFormulario();
