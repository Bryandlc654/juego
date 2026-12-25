// Patatrote: arranque, bucle de dibujo y flujo título -> cuenta atrás -> carrera -> resultados.
// En modo multijugador el anfitrión recibe mandos por SSE desde el servidor local y dibuja un
// cuadrante (cámara propia) por cada jugador conectado con su móvil.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { PERSONAJES, crearPersonaje } from '../personajes.js';
import { DT, reaparecer } from './fisica.js';
import { NIVELES } from './niveles.js';
import { crearCarrera } from './simulacion.js';
import { ESCENAS } from './escenas.js';
import { crearEtiquetas } from './etiquetas.js';
import { crearTapables, alfaRival, liberar } from './transparencia.js';
import { vaciarMateriales } from './materiales.js';
import { crearCorredor } from './corredor.js';
import { crearCamara } from './camara.js';
import { crearEntrada } from './entrada.js';
import { crearHud, mejorTiempo, formato } from './hud.js';
import { dibujarQR } from './qr.js';
import { crearConfeti } from './confeti.js';
import { sonar, activar, silenciar, silenciado } from './sonido.js';

const $ = (id) => document.getElementById(id);
const q = new URLSearchParams(location.search);
const AUTO = q.has('auto'), T_INICIAL = Math.max(0, +q.get('t') || 0);
const TRAMO = Math.max(1, Math.floor(+q.get('tramo') || 1));
const SALA = /^[a-zA-Z0-9_-]{1,24}$/.test(q.get('sala') || '') ? q.get('sala') : 'patatrote';
const CALIDAD_BAJA = q.get('calidad') === 'baja'; // equipos modestos, TV antiguas y pruebas E2E
const Z_TITULO = 4;
let nivel = NIVELES[q.get('nivel')] ? +q.get('nivel') : 1;

let render;
try {
  render = new THREE.WebGLRenderer({ antialias: !CALIDAD_BAJA });
} catch (e) {
  console.error(e);
  $('cargando').textContent = 'No se pudo iniciar el juego. Tu navegador necesita WebGL.';
  throw e;
}
render.domElement.setAttribute('aria-label', 'Escena 3D de la carrera');
render.domElement.setAttribute('role', 'img');
render.setPixelRatio(CALIDAD_BAJA ? 1 : Math.min(devicePixelRatio, 2));
render.shadowMap.enabled = true;
render.shadowMap.autoUpdate = false; // se actualiza una sola vez por fotograma aunque haya varios cuadrantes
render.toneMapping = THREE.NeutralToneMapping;
document.body.prepend(render.domElement);

const escena = new THREE.Scene();
escena.background = new THREE.Color('#f6e7c8');
escena.fog = new THREE.Fog('#f6e7c8', 55, 150);
escena.environment = new THREE.PMREMGenerator(render).fromScene(new RoomEnvironment(), 0.04).texture;
escena.environmentIntensity = 0.55;
const sol = new THREE.DirectionalLight('#fff3dc', 2.1);
sol.castShadow = true; sol.shadow.mapSize.set(CALIDAD_BAJA ? 512 : 2048, CALIDAD_BAJA ? 512 : 2048);
Object.assign(sol.shadow.camera, { left: -16, right: 16, top: 20, bottom: -14, near: 1, far: 70 });
sol.shadow.normalBias = 0.03;
escena.add(sol, sol.target);

let escenario = null, decorado = null, confeti = null, tapables = null;
const etiquetas = crearEtiquetas($('etiquetas'));

/** Monta el aspecto del nivel elegido y libera el anterior. */
function cargarNivel(id) {
  if (escenario) {
    tapables.liberar(); liberar(escenario.raiz); liberar(decorado); liberar(confeti.malla);
    vaciarMateriales();
  }
  nivel = id;
  const aspecto = ESCENAS[id];
  escenario = aspecto.escenario(NIVELES[id].crear());
  decorado = aspecto.decorado();
  confeti = crearConfeti(NIVELES[id].metaZ + 4, aspecto.burbujas);
  escena.add(escenario.raiz, decorado, confeti.malla);
  tapables = crearTapables([escenario.raiz, decorado]);
  escena.background.set(aspecto.cielo); escena.fog.color.set(aspecto.cielo);
  document.body.dataset.nivel = id;
  document.title = `Patatrote · ${NIVELES[id].nombre}`;
  $('subtitulo').textContent = `Nivel ${id} · ${NIVELES[id].nombre}`;
  for (const cont of [$('niveles'), $('lobby-niveles')]) {
    [...cont.children].forEach((b) => b.setAttribute('aria-pressed', +b.dataset.v === id));
  }
}
for (const cont of [$('niveles'), $('lobby-niveles')]) {
  for (const N of Object.values(NIVELES)) {
    const b = document.createElement('button');
    b.dataset.v = N.id; b.innerHTML = `<b>Nivel ${N.id}</b><small>${N.nombre}</small>`;
    b.onclick = () => { activar(); sonar('boton'); if (N.id !== nivel) cargarNivel(N.id); };
    cont.append(b);
  }
}

const vista = crearCamara(), hud = crearHud();
let fase = 'titulo', carrera = null, dibujados = [], elegido = 'chispa', pausa = false, acumulado = 0, tFin = 0, ultimaCuenta = 0, preparando = false;
let semilla = (Date.now() % 100000) | 0;
if (AUTO) semilla = +q.get('semilla') || 3;

// ---------- Multijugador: estado del anfitrión ----------
let multi = null;                 // { jugadores, finEn, confeti } mientras hay carrera multijugador
let vistas = [vista];             // una cámara por humano (en individual, solo `vista`)
let cuadrantesHud = [];           // rótulos DOM de cada cuadrante
let servidor = null;              // datos de /api/info si el servidor local está disponible
let fuenteSala = null;            // EventSource del anfitrión
let salaInfo = { fase: 'lobby', maxJugadores: 8, jugadores: [] };
const entradas = new Map();       // idJugador -> { jx, jy, saltarPendiente }
let ultimoEstadoEnvio = -1e9;
let lobbyUrlIdx = 0, qrPintado = '';

function pantalla(nombre) {
  fase = nombre;
  document.body.dataset.fase = nombre;
  document.body.classList.toggle('pausa', pausa);
  ajustarCamaras();
}

// ---------- Pantalla de título ----------
const vitrina = new THREE.Group();
escena.add(vitrina);
const aro = new THREE.Mesh(new THREE.RingGeometry(0.6, 0.78, 40), new THREE.MeshBasicMaterial({ color: '#ffd23f' }));
aro.rotation.x = -Math.PI / 2;
vitrina.add(aro);
let modelos = [];
async function montarVitrina() {
  modelos = await Promise.all(PERSONAJES.map((p) => crearPersonaje(p.id)));
  modelos.forEach((m, i) => {
    m.objeto.position.set((i - 1.5) * 1.45, 0, Z_TITULO);
    vitrina.add(m.objeto); m.animar('reposo');
  });
  elegir(elegido);
}
function elegir(id) {
  elegido = id;
  [...$('corredores').children].forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === id));
  modelos.forEach((m, i) => {
    const yo = PERSONAJES[i].id === id;
    m.animar(yo ? 'victoria' : 'reposo');
    if (yo) aro.position.set((i - 1.5) * 1.45, 0.02, Z_TITULO);
  });
}
for (const p of PERSONAJES) {
  const b = document.createElement('button');
  b.dataset.v = p.id; b.innerHTML = `<b>${p.nombre}</b><small>${p.especie}</small>`;
  b.style.setProperty('--c', p.color);
  b.onclick = () => { activar(); sonar('boton'); elegir(p.id); };
  $('corredores').append(b);
}

// ---------- Lobby multijugador ----------
function jugadoresConectados() {
  return salaInfo.jugadores.filter((j) => j.conectado)
    .slice(0, servidor?.maxJugadores ?? 8)
    .map(({ id, nombre, personaje }) => ({ id, nombre, personaje }));
}

function pintarQR(url) {
  if (!url || url === qrPintado) return;
  try {
    dibujarQR($('lobby-qr'), url);
    qrPintado = url;
    $('lobby-qr').setAttribute('aria-label', `Código QR para abrir el mando en el móvil: ${url}`);
  } catch (e) { console.error(e); }
}

function actualizarLobby() {
  if (!servidor) return;
  const jugadores = salaInfo.jugadores;
  const conectados = jugadores.filter((j) => j.conectado).length;
  const max = servidor.maxJugadores ?? 8;
  const ips = servidor.ips?.length ? servidor.ips : [location.hostname];
  const urls = ips.map((ip) => `http://${ip}:${servidor.puerto}/mando.html?sala=${encodeURIComponent(SALA)}`);
  if (lobbyUrlIdx >= urls.length) lobbyUrlIdx = 0;
  $('lobby-url').textContent = urls[lobbyUrlIdx];
  pintarQR(urls[lobbyUrlIdx]);
  const chips = $('lobby-ips');
  if (urls.length > 1) {
    chips.hidden = false;
    chips.replaceChildren(...ips.map((ip, i) => {
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = ip; b.title = urls[i];
      b.setAttribute('aria-pressed', i === lobbyUrlIdx ? 'true' : 'false');
      b.onclick = () => { lobbyUrlIdx = i; actualizarLobby(); };
      return b;
    }));
  } else {
    chips.hidden = true; chips.replaceChildren();
  }
  const abierta = fuenteSala?.readyState === EventSource.OPEN;
  $('lobby-estado').textContent = abierta ? `Sala «${SALA}» conectada`
    : fuenteSala?.readyState === EventSource.CONNECTING ? 'Conectando con la sala…' : 'Sin conexión con el servidor';
  $('lobby-max').textContent = `${conectados} conectado${conectados === 1 ? '' : 's'} · máximo ${max} · mínimo 1 para iniciar`;
  const cont = $('sala-jugadores');
  if (!jugadores.length) {
    const p = document.createElement('p');
    p.className = 'sala-vacia'; p.textContent = 'Aún no hay móviles conectados.';
    cont.replaceChildren(p);
  } else {
    cont.replaceChildren(...jugadores.map((j) => {
      const info = PERSONAJES.find((p) => p.id === j.personaje) ?? PERSONAJES[0];
      const card = document.createElement('div');
      card.className = 'jugador-sala' + (j.conectado ? '' : ' desconectado');
      card.style.setProperty('--c', info.color);
      const nombre = document.createElement('b'); nombre.textContent = j.nombre;
      const pers = document.createElement('small'); pers.textContent = `${info.nombre} · ${info.especie}`;
      const estado = document.createElement('span'); estado.className = 'estado';
      estado.textContent = j.conectado ? 'conectado' : 'sin conexión';
      card.append(nombre, pers, estado);
      return card;
    }));
  }
  $('iniciar-multi').disabled = conectados < 1 || preparando || !abierta;
}

function abrirLobby() {
  if (!servidor) return;
  document.body.classList.add('en-lobby');
  actualizarLobby();
  $('cerrar-lobby').focus();
}
function cerrarLobby() { document.body.classList.remove('en-lobby'); }

function conectarSala() {
  fuenteSala?.close();
  fuenteSala = new EventSource(`api/eventos?sala=${encodeURIComponent(SALA)}&rol=anfitrion`);
  fuenteSala.addEventListener('sala', (ev) => {
    let d; try { d = JSON.parse(ev.data); } catch { return; }
    salaInfo = {
      fase: d.fase ?? 'lobby',
      maxJugadores: d.maxJugadores ?? servidor?.maxJugadores ?? 8,
      jugadores: Array.isArray(d.jugadores) ? d.jugadores : [],
    };
    actualizarLobby();
    alCambiarSala();
  });
  fuenteSala.addEventListener('entrada', (ev) => {
    let d; try { d = JSON.parse(ev.data); } catch { return; }
    for (const [id, m] of Object.entries(d.jugadores ?? {})) {
      let e = entradas.get(id);
      if (!e) { e = { jx: 0, jy: 0, saltarPendiente: false }; entradas.set(id, e); }
      e.jx = Number.isFinite(+m.jx) ? Math.max(-1, Math.min(1, +m.jx)) : 0;
      e.jy = Number.isFinite(+m.jy) ? Math.max(-1, Math.min(1, +m.jy)) : 0;
      if (m.saltar) e.saltarPendiente = true;
    }
  });
  fuenteSala.onopen = () => actualizarLobby();
  fuenteSala.onerror = () => {
    const est = $('lobby-estado');
    if (est) est.textContent = 'Conexión con el servidor perdida; reintentando…';
    actualizarLobby();
  };
}

async function detectarServidor() {
  let info = null;
  try {
    const r = await fetch('api/info', { cache: 'no-store' });
    if (r.ok) {
      const d = await r.json();
      if (d && Array.isArray(d.ips) && d.puerto) info = d;
    }
  } catch { /* sin API accesible */ }
  if (info) {
    servidor = info;
    $('multijugador').hidden = false;
    $('aviso-multi').hidden = true;
    conectarSala();
    return;
  }
  // Sin servidor la partida individual funciona igual; en local avisamos de cómo activar el multijugador.
  if (/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)) $('aviso-multi').hidden = false;
}

function alCambiarSala() {
  if (!multi || !carrera) return;
  for (const j of multi.jugadores) {
    const c = carrera.corredores.find((k) => k.idJugador === j.id);
    if (!c) continue;
    const conectado = !!salaInfo.jugadores.find((k) => k.id === j.id)?.conectado;
    if (!conectado && !c.ia) {
      carrera.darControlIA(c);
      entradas.set(j.id, { jx: 0, jy: 0, saltarPendiente: false });
    } else if (conectado && c.ia && c.abandonado && c.tiempo === null) {
      c.ia = null; c.abandonado = false;
      entradas.set(j.id, { jx: 0, jy: 0, saltarPendiente: false });
    }
  }
}

function estadoActual() {
  if (!multi || !carrera) return { fase: 'lobby', t: 0, jugadores: [] };
  const clasif = carrera.clasificacion();
  return {
    fase,
    t: Math.max(0, carrera.t),
    jugadores: multi.jugadores.map((j) => {
      const c = carrera.corredores.find((k) => k.idJugador === j.id);
      return { id: j.id, puesto: c ? clasif.indexOf(c) + 1 : null, tiempo: c?.tiempo ?? null, ia: !!c?.abandonado };
    }),
  };
}

function publicarEstado(estado) {
  if (!servidor) return;
  fetch('api/anfitrion', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sala: SALA, accion: 'estado', estado }),
  }).catch(() => { /* si falla, se reintenta en el siguiente envío */ });
}

function enviarEstadoMulti(forzar = false) {
  if (!multi || !carrera || !servidor) return;
  const ahora = performance.now();
  if (!forzar && ahora - ultimoEstadoEnvio < 150) return;
  ultimoEstadoEnvio = ahora;
  publicarEstado(estadoActual());
}

async function iniciarMulti() {
  if (!servidor || preparando) return;
  const jugadores = jugadoresConectados();
  if (jugadores.length < 1) { actualizarLobby(); return; }
  cerrarLobby();
  activar(); sonar('boton');
  const ok = await empezar({ jugadores });
  if (!ok && fase === 'titulo') abrirLobby();
}

// ---------- Cuadrantes ----------
function rejillaMulti(n) {
  const cols = n <= 2 ? n : n <= 4 ? 2 : n <= 6 ? 3 : 4;
  const filas = Math.ceil(n / cols);
  const rects = [];
  for (let fila = 0; fila < filas; fila++) {
    const enFila = Math.min(cols, n - fila * cols);
    const y0 = Math.round((fila * innerHeight) / filas), y1 = Math.round(((fila + 1) * innerHeight) / filas);
    for (let col = 0; col < enFila; col++) {
      const x0 = Math.round((col * innerWidth) / enFila), x1 = Math.round(((col + 1) * innerWidth) / enFila);
      rects.push({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 });
    }
  }
  return rects;
}

function limpiarCuadrantesHud() {
  cuadrantesHud = [];
  $('cuadrantes').replaceChildren();
}

function crearCuadrantesHud(jugadores) {
  limpiarCuadrantesHud();
  const cont = $('cuadrantes');
  jugadores.forEach((j) => {
    const info = PERSONAJES.find((p) => p.id === j.personaje) ?? PERSONAJES[0];
    const el = document.createElement('div');
    el.className = 'cuadrante-hud';
    el.style.setProperty('--c', info.color);
    const rotulo = document.createElement('div'); rotulo.className = 'rotulo';
    const nombre = document.createElement('b'); nombre.textContent = j.nombre;
    const especie = document.createElement('small'); especie.textContent = info.especie;
    const puesto = document.createElement('span'); puesto.className = 'puesto';
    const tiempo = document.createElement('span'); tiempo.className = 'tiempo';
    rotulo.append(nombre, especie, puesto, tiempo);
    el.append(rotulo);
    cont.append(el);
    cuadrantesHud.push({ el, nombre, puesto, tiempo, info, id: j.id });
  });
}

function posicionarCuadrantesHud(rects) {
  cuadrantesHud.forEach((h, i) => {
    const r = rects[i];
    if (!r) return;
    h.el.style.left = `${r.x}px`; h.el.style.top = `${r.y}px`;
    h.el.style.width = `${r.w}px`; h.el.style.height = `${r.h}px`;
  });
}

function actualizarCuadrantesHud() {
  if (!cuadrantesHud.length) return;
  const clasif = carrera.clasificacion();
  const t = Math.max(0, carrera.t);
  cuadrantesHud.forEach((h, i) => {
    const c = carrera.corredores[i];
    if (!c) return;
    const nombre = c.abandonado ? `${c.nombre} (IA)` : c.nombre;
    if (h.nombre.textContent !== nombre) h.nombre.textContent = nombre;
    h.el.classList.toggle('ia', !!c.abandonado);
    const ps = `${clasif.indexOf(c) + 1}º/8`;
    if (h.puesto.textContent !== ps) h.puesto.textContent = ps;
    const ts = formato(c.tiempo ?? t);
    if (h.tiempo.textContent !== ts) h.tiempo.textContent = ts;
  });
}

function ajustarCamaras() {
  const enMulti = !!multi && !!carrera && fase !== 'resultados' && fase !== 'titulo';
  if (enMulti) {
    const rects = rejillaMulti(multi.jugadores.length);
    vistas.forEach((v, i) => { if (rects[i]) v.ajustar(rects[i].w, rects[i].h); });
    posicionarCuadrantesHud(rects);
  } else {
    vista.ajustar(innerWidth, innerHeight);
  }
}

// ---------- Carrera ----------
async function empezar({ cuenta = 3.6, jugadores = null } = {}) {
  if (preparando) return false;
  preparando = true;
  try {
    const multiNuevo = Array.isArray(jugadores) && jugadores.length > 0 ? jugadores : null;
    const nueva = crearCarrera({ semilla: semilla++, personaje: elegido, auto: multiNuevo ? false : AUTO, tramo: TRAMO, cuenta, nivel, jugadores: multiNuevo });
    const nuevos = await Promise.all(nueva.corredores.map(crearCorredor));
    quitarCorredores();
    carrera = nueva; dibujados = nuevos;
    multi = multiNuevo ? { jugadores: multiNuevo.map((j) => ({ ...j })), finEn: null, confeti: false } : null;
    vistas = multiNuevo ? multiNuevo.map((_, i) => (i === 0 ? vista : crearCamara())) : [vista];
    vistas.forEach((v) => v.reiniciar());
    if (multi) {
      for (const j of multi.jugadores) entradas.set(j.id, { jx: 0, jy: 0, saltarPendiente: false });
      crearCuadrantesHud(multi.jugadores);
    } else {
      etiquetas.crear(carrera.corredores);
    }
    dibujados.forEach((d) => escena.add(d.grupo));
    vitrina.visible = false; pausa = false; acumulado = 0; tFin = 0; ultimaCuenta = 0; ultimoEstadoEnvio = -1e9;
    confeti.parar(); entrada.limpiar(); hud.preparar(carrera.corredores); hud.aviso('');
    document.body.classList.toggle('multijugador', !!multi);
    pantalla(cuenta ? 'cuenta' : 'carrera');
    if (multi) enviarEstadoMulti(true);
    document.activeElement?.blur();
    return true;
  } catch (e) {
    console.error(e);
    if (document.body.classList.contains('listo')) hud.aviso('No se pudo cargar la carrera. Recarga la página.');
    else $('cargando').textContent = 'No se pudo cargar el juego. Recarga la página.';
    return false;
  } finally {
    preparando = false;
  }
}
function quitarCorredores() {
  dibujados.forEach((d) => { escena.remove(d.grupo); d.liberar(); });
  dibujados = []; etiquetas.limpiar(); limpiarCuadrantesHud();
}
function alTitulo() {
  const eraMulti = !!multi;
  quitarCorredores();
  multi = null; vistas = [vista];
  document.body.classList.remove('multijugador');
  carrera = null; pausa = false; vitrina.visible = true;
  confeti.parar(); hud.aviso(''); pantalla('titulo'); $('correr').focus();
  if (eraMulti) publicarEstado({ fase: 'lobby', t: 0, jugadores: [] });
}

/** Pompas reventadas cerca de algún humano activo (para el sonido). */
const reventadas = () => {
  const focos = multi ? carrera.corredores.filter((c) => c.jugador && !c.abandonado) : [carrera.jugador];
  return carrera.mundo.solidos.filter((s) => s.ausente > 0 && focos.some((c) => Math.abs(s.z - c.z) < 9)).length;
};

function avanzar(mando) {
  const antesPompas = reventadas();
  carrera.paso(mando);
  if (reventadas() > antesPompas) sonar('pompa');
  if (multi) {
    const humanos = carrera.corredores.filter((c) => c.jugador);
    humanos.forEach((c, i) => {
      if (c.evento === 'golpe') vistas[i]?.sacudir();
      if (c.evento) sonar(c.evento);
      if (c.evento === 'meta' && !multi.confeti) { multi.confeti = true; confeti.lanzar(); }
    });
    if (multi.finEn === null && humanos.every((c) => c.tiempo !== null)) multi.finEn = carrera.t;
    return;
  }
  const c = carrera.jugador;
  if (c.evento === 'golpe') vista.sacudir();
  if (c.evento) sonar(c.evento);
  if (c.evento === 'meta') {
    confeti.lanzar(); tFin = carrera.t;
    const previo = mejorTiempo(nivel, AUTO || TRAMO > 1 ? null : c.tiempo);
    if (!AUTO && TRAMO === 1) hud.record(c.tiempo, previo);
  }
}

function cuentaAtras() {
  const t = carrera.t;
  if (t < 0) {
    const n = Math.min(3, Math.ceil(-t));
    hud.aviso(t > -3 ? String(n) : '¿Listos?');
    if (t > -3 && n !== ultimaCuenta) { ultimaCuenta = n; sonar('cuenta'); }
  } else {
    if (fase === 'cuenta') { pantalla('carrera'); sonar('ya'); if (multi) enviarEstadoMulti(true); }
    hud.aviso(t < 0.8 && TRAMO === 1 ? '¡Ya!' : (!multi && carrera.jugador.tiempo !== null && fase === 'carrera' ? '¡Llegaste!' : ''));
  }
  const listo = multi
    ? (multi.finEn !== null && carrera.corredores.filter((c) => c.jugador).every((c) => c.tiempo !== null) && t > multi.finEn + 2)
    : (carrera.jugador.tiempo !== null && t > tFin + 2);
  if (fase === 'carrera' && listo) {
    hud.aviso(''); $('siguiente').hidden = !NIVELES[nivel + 1];
    if (multi || AUTO || TRAMO > 1) hud.sinRecord();
    $('cambiar').textContent = multi ? 'Volver al lobby' : 'Cambiar corredor';
    pantalla('resultados');
    if (multi) enviarEstadoMulti(true);
    $('otra').focus({ preventScroll: true });
  }
}

function pausar(v = !pausa) {
  if (!carrera || fase === 'resultados') return;
  pausa = v; pantalla(fase);
  if (v) $('seguir').focus(); else document.activeElement?.blur();
}
function alPunto() {
  if (multi) return;
  if (fase === 'carrera' && !pausa && carrera.jugador.tiempo === null) {
    const c = carrera.jugador;
    reaparecer(c, carrera.mundo.punto(c)); Object.assign(c.anterior, { x: c.x, y: c.y, z: c.z });
    sonar('caida');
  }
}

const botonSonido = $('sonido');
function pintarSonido() {
  const m = silenciado();
  botonSonido.textContent = m ? '🔇' : '🔊';
  botonSonido.setAttribute('aria-label', m ? 'Activar sonido' : 'Silenciar sonido');
  botonSonido.setAttribute('aria-pressed', m);
}
function alSilenciar() {
  silenciar();
  pintarSonido();
}
pintarSonido();
botonSonido.onclick = () => { activar(); alSilenciar(); botonSonido.blur(); };

const entrada = crearEntrada({
  lienzo: render.domElement, palanca: $('palanca'), botonSalto: $('salto'),
  alGirar: (x, y) => { if (carrera && !pausa && !multi) vista.girar(x, y); },
  alPausar: () => pausar(), alReiniciar: alPunto, alSilenciar,
});
$('correr').onclick = () => { activar(); sonar('boton'); cerrarLobby(); empezar(); };
$('multijugador').onclick = () => { activar(); sonar('boton'); abrirLobby(); };
$('cerrar-lobby').onclick = () => { sonar('boton'); cerrarLobby(); $('correr').focus(); };
$('iniciar-multi').onclick = () => iniciarMulti();
$('otra').onclick = () => {
  activar(); sonar('boton');
  if (!multi) { empezar(); return; }
  const jugadores = jugadoresConectados();
  if (jugadores.length < 1) { alTitulo(); abrirLobby(); return; }
  empezar({ jugadores });
};
$('cambiar').onclick = () => {
  if (multi) { alTitulo(); abrirLobby(); return; }
  alTitulo();
};
$('siguiente').onclick = () => {
  activar();
  if (multi) {
    const jugadores = jugadoresConectados();
    if (jugadores.length < 1) { alTitulo(); abrirLobby(); return; }
    quitarCorredores(); carrera = null;
    cargarNivel(nivel + 1);
    empezar({ jugadores });
    return;
  }
  quitarCorredores(); carrera = null;
  cargarNivel(nivel + 1);
  empezar();
};
$('seguir').onclick = () => pausar(false);
$('salir').onclick = alTitulo;
$('pausar').onclick = () => pausar();
addEventListener('keydown', activar, { once: true });
addEventListener('pointerdown', activar);
document.addEventListener('visibilitychange', () => { if (document.hidden && fase === 'carrera' && !AUTO) pausar(true); });
const tactil = () => document.body.classList.add('tactil');
if (matchMedia('(pointer: coarse)').matches) tactil();
addEventListener('touchstart', tactil, { once: true, passive: true });

function ajustar() { render.setSize(innerWidth, innerHeight); ajustarCamaras(); }
addEventListener('resize', ajustar); ajustar();

/** Rectángulos de la interfaz que los nombres deben esquivar. */
function zonasOcupadas() {
  const ids = fase === 'resultados' ? ['resultados', 'sonido'] : ['marcador', 'barra', 'utiles'];
  return ids.map((id) => $(id).getBoundingClientRect()).filter((r) => r.width)
    .map((r) => ({ x0: r.left, x1: r.right, y0: r.top, y1: r.bottom }));
}

// ---------- Bucle: física a paso fijo con acumulador e interpolación ----------
let antes = performance.now(), reloj = 0;
function cuadro(ahora) {
  const dt = Math.max(0, Math.min((ahora - antes) / 1000, 0.1)); antes = ahora; reloj += dt;
  if (carrera) {
    if (!pausa) {
      acumulado += dt;
      while (acumulado >= DT) {
        if (multi) {
          const mandos = multi.jugadores.map((j) => {
            const e = entradas.get(j.id);
            if (!e) return { x: 0, z: 0, saltar: false };
            const m = { x: -e.jx, z: -e.jy, saltar: !!e.saltarPendiente };
            e.saltarPendiente = false;
            return m;
          });
          avanzar(mandos);
        } else {
          avanzar(entrada.leer(vista.yaw));
        }
        acumulado -= DT;
      }
    }
    const alfa = acumulado / DT;
    cuentaAtras();
    if (!carrera) return;
    escenario.sincronizar(carrera.t - DT + alfa * DT, carrera.mundo);
    dibujados.forEach((d) => d.dibujar(alfa, pausa ? 0 : dt));
    const resultados = fase === 'resultados';
    const enCuadrantes = !!multi && !resultados;
    if (enCuadrantes) {
      vistas.forEach((v, i) => v.seguir(dibujados[i].grupo.position, dt, carrera.mundo));
      const pares = vistas.map((v, i) => ({ camara: v.camara, jugador: dibujados[i].grupo.position }));
      tapables.actualizarMulti(pares, dt);
      for (const d of dibujados) {
        if (!d.velo) continue;
        let alfaV = 1;
        for (let i = 0; i < vistas.length; i++) {
          alfaV = Math.min(alfaV, alfaRival(vistas[i].camara.position, dibujados[i].grupo.position, d.grupo.position));
        }
        d.velo.fundir(alfaV, dt);
      }
      actualizarCuadrantesHud();
    } else {
      const p = dibujados[0].grupo.position;
      if (resultados) vista.celebrar(NIVELES[nivel].metaZ + 6);
      else vista.seguir(p, dt, carrera.mundo);
      const ojo = vista.camara.position;
      dibujados.forEach((d) => d.velo?.fundir(resultados ? 1 : alfaRival(ojo, p, d.grupo.position), dt));
      tapables.actualizarMulti([{ camara: vista.camara, jugador: p }], dt);
      if (!multi) etiquetas.actualizar(vista.camara, dibujados.map((d) => d.grupo.position), dt, !resultados, zonasOcupadas());
    }
    let fx = 0, fy = 0, fz = 0;
    if (enCuadrantes) {
      for (let i = 0; i < multi.jugadores.length; i++) {
        const p = dibujados[i].grupo.position;
        fx += p.x; fy += p.y; fz += p.z;
      }
      fx /= multi.jugadores.length; fy /= multi.jugadores.length; fz /= multi.jugadores.length;
    } else {
      const p = dibujados[0].grupo.position; fx = p.x; fy = p.y; fz = p.z;
    }
    sol.target.position.set(fx * 0.5, Math.max(fy, 0), fz + 5);
    hud.actualizar(carrera);
    if (resultados) hud.tabla(carrera);
    if (multi && !resultados) enviarEstadoMulti();
  } else {
    escenario.sincronizar(reloj);
    tapables.actualizarMulti([{ camara: vista.camara, jugador: aro.position }], dt);
    modelos.forEach((m) => m.actualizar(dt));
    vista.titulo(Z_TITULO);
    sol.target.position.set(0, 0, Z_TITULO);
  }
  sol.position.copy(sol.target.position).add({ x: 9, y: 24, z: -7 });
  confeti.actualizar(dt);
  render.shadowMap.needsUpdate = true;
  if (multi && carrera && fase !== 'resultados') {
    const rects = rejillaMulti(multi.jugadores.length);
    render.setScissorTest(true);
    for (let i = 0; i < rects.length; i++) {
      const r = rects[i];
      const y = innerHeight - r.y - r.h;
      render.setViewport(r.x, y, r.w, r.h);
      render.setScissor(r.x, y, r.w, r.h);
      render.render(escena, vistas[i].camara);
    }
    render.setScissorTest(false);
    render.setViewport(0, 0, innerWidth, innerHeight);
  } else {
    render.render(escena, vista.camara);
  }
}

// Depuración: estado mínimo consultable
window.__juego = {
  get fase() { return fase; },
  get nivel() { return nivel; },
  get modo() { return multi ? 'multijugador' : 'individual'; },
  get camaras() { return vistas.length; },
  get cuadrantes() { return cuadrantesHud.length; },
  get memoria() { return { ...render.info.memory }; },
  get tiempo() { return carrera?.t ?? 0; },
  get entradas() {
    return multi ? multi.jugadores.map((j) => {
      const e = entradas.get(j.id);
      return { id: j.id, jx: e?.jx ?? 0, jy: e?.jy ?? 0, saltar: !!e?.saltarPendiente };
    }) : [];
  },
  get sala() {
    return {
      fase: salaInfo.fase, maxJugadores: salaInfo.maxJugadores,
      jugadores: salaInfo.jugadores.map((j) => ({ ...j })),
    };
  },
  get corredores() {
    return (carrera?.corredores ?? []).map((c) => ({
      nombre: c.nombre, personaje: c.personaje, x: c.x, y: c.y, z: c.z, tiempo: c.tiempo,
      golpes: c.golpes, caidas: c.caidas, humano: !!c.jugador, idJugador: c.idJugador,
      ia: !!c.ia, abandonado: !!c.abandonado,
    }));
  },
};

async function arrancar() {
  pantalla('titulo');
  cargarNivel(nivel);
  await montarVitrina();
  if (AUTO) {
    if (!(await empezar({ cuenta: 0 }))) return;
    if (T_INICIAL) { // avance de golpe antes del primer dibujo
      while (carrera.t < T_INICIAL) avanzar();
    }
  }
  document.body.classList.add('listo');
  antes = performance.now();
  detectarServidor();
  render.setAnimationLoop(cuadro);
}
arrancar().catch((e) => { console.error(e); $('cargando').textContent = 'No se pudo cargar el juego. Recarga la página.'; });
