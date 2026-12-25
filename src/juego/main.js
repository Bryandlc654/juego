// Patatrote: arranque, bucle de dibujo y flujo título -> cuenta atrás -> carrera -> resultados.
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
import { crearHud, mejorTiempo } from './hud.js';
import { crearConfeti } from './confeti.js';
import { sonar, activar, silenciar, silenciado } from './sonido.js';

const $ = (id) => document.getElementById(id);
const q = new URLSearchParams(location.search);
const AUTO = q.has('auto'), T_INICIAL = Math.max(0, +q.get('t') || 0);
const TRAMO = Math.max(1, Math.floor(+q.get('tramo') || 1));
const Z_TITULO = 4;
let nivel = NIVELES[q.get('nivel')] ? +q.get('nivel') : 1;

let render;
try {
  render = new THREE.WebGLRenderer({ antialias: true });
} catch (e) {
  console.error(e);
  $('cargando').textContent = 'No se pudo iniciar el juego. Tu navegador necesita WebGL.';
  throw e;
}
render.domElement.setAttribute('aria-label', 'Escena 3D de la carrera');
render.domElement.setAttribute('role', 'img');
render.setPixelRatio(Math.min(devicePixelRatio, 2));
render.shadowMap.enabled = true;
render.toneMapping = THREE.NeutralToneMapping;
document.body.prepend(render.domElement);

const escena = new THREE.Scene();
escena.background = new THREE.Color('#f6e7c8');
escena.fog = new THREE.Fog('#f6e7c8', 55, 150);
escena.environment = new THREE.PMREMGenerator(render).fromScene(new RoomEnvironment(), 0.04).texture;
escena.environmentIntensity = 0.55;
const sol = new THREE.DirectionalLight('#fff3dc', 2.1);
sol.castShadow = true; sol.shadow.mapSize.set(2048, 2048);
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
  [...$('niveles').children].forEach((b) => b.setAttribute('aria-pressed', +b.dataset.v === id));
}
for (const N of Object.values(NIVELES)) {
  const b = document.createElement('button');
  b.dataset.v = N.id; b.innerHTML = `<b>Nivel ${N.id}</b><small>${N.nombre}</small>`;
  b.onclick = () => { activar(); sonar('boton'); if (N.id !== nivel) cargarNivel(N.id); };
  $('niveles').append(b);
}

const vista = crearCamara(), hud = crearHud();
let fase = 'titulo', carrera = null, dibujados = [], elegido = 'chispa', pausa = false, acumulado = 0, tFin = 0, ultimaCuenta = 0, preparando = false, semilla = (Date.now() % 100000) | 0;
if (AUTO) semilla = +q.get('semilla') || 3;

function pantalla(nombre) {
  fase = nombre;
  document.body.dataset.fase = nombre;
  document.body.classList.toggle('pausa', pausa);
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

// ---------- Carrera ----------
async function empezar({ cuenta = 3.6 } = {}) {
  if (preparando) return false;
  preparando = true;
  try {
    const nueva = crearCarrera({ semilla: semilla++, personaje: elegido, auto: AUTO, tramo: TRAMO, cuenta, nivel });
    const nuevos = await Promise.all(nueva.corredores.map(crearCorredor));
    quitarCorredores();
    carrera = nueva; dibujados = nuevos;
    etiquetas.crear(carrera.corredores);
    dibujados.forEach((d) => escena.add(d.grupo));
    vitrina.visible = false; pausa = false; acumulado = 0; tFin = 0; ultimaCuenta = 0;
    confeti.parar(); entrada.limpiar(); vista.reiniciar(); hud.preparar(carrera.corredores); hud.aviso('');
    pantalla(cuenta ? 'cuenta' : 'carrera');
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
  dibujados = []; etiquetas.limpiar();
}
function alTitulo() {
  quitarCorredores();
  carrera = null; pausa = false; vitrina.visible = true;
  confeti.parar(); hud.aviso(''); pantalla('titulo'); $('correr').focus();
}

/** Pompas reventadas cerca del jugador (para el sonido). */
const reventadas = () => carrera.mundo.solidos.filter((s) => s.ausente > 0 && Math.abs(s.z - carrera.jugador.z) < 9).length;

function avanzar(mando) {
  const antesPompas = reventadas();
  carrera.paso(mando);
  if (reventadas() > antesPompas) sonar('pompa');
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
    if (fase === 'cuenta') { pantalla('carrera'); sonar('ya'); }
    hud.aviso(t < 0.8 && TRAMO === 1 ? '¡Ya!' : carrera.jugador.tiempo !== null && fase === 'carrera' ? '¡Llegaste!' : '');
  }
  if (fase === 'carrera' && carrera.jugador.tiempo !== null && t > tFin + 2) {
    hud.aviso(''); $('siguiente').hidden = !NIVELES[nivel + 1]; if (AUTO || TRAMO > 1) hud.sinRecord(); pantalla('resultados'); $('otra').focus({ preventScroll: true });
  }
}

function pausar(v = !pausa) {
  if (!carrera || fase === 'resultados') return;
  pausa = v; pantalla(fase);
  if (v) $('seguir').focus(); else document.activeElement?.blur();
}
function alPunto() {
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
  alGirar: (x, y) => { if (carrera && !pausa) vista.girar(x, y); },
  alPausar: () => pausar(), alReiniciar: alPunto, alSilenciar,
});
$('correr').onclick = () => { activar(); sonar('boton'); empezar(); };
$('otra').onclick = () => { activar(); empezar(); };
$('cambiar').onclick = alTitulo;
$('siguiente').onclick = () => {
  activar();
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

function ajustar() { render.setSize(innerWidth, innerHeight); vista.ajustar(innerWidth, innerHeight); }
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
        avanzar(entrada.leer(vista.yaw));
        acumulado -= DT;
      }
    }
    const alfa = acumulado / DT;
    cuentaAtras();
    if (!carrera) return;
    escenario.sincronizar(carrera.t - DT + alfa * DT, carrera.mundo);
    dibujados.forEach((d) => d.dibujar(alfa, pausa ? 0 : dt));
    const p = dibujados[0].grupo.position, resultados = fase === 'resultados';
    if (resultados) vista.celebrar(NIVELES[nivel].metaZ + 6);
    else vista.seguir(p, dt, carrera.mundo);
    const ojo = vista.camara.position;
    dibujados.forEach((d) => d.velo?.fundir(resultados ? 1 : alfaRival(ojo, p, d.grupo.position), dt));
    tapables.actualizar(ojo, p, dt);
    etiquetas.actualizar(vista.camara, dibujados.map((d) => d.grupo.position), dt, !resultados, zonasOcupadas());
    sol.target.position.set(p.x * 0.5, Math.max(p.y, 0), p.z + 5);
    hud.actualizar(carrera);
    if (fase === 'resultados') hud.tabla(carrera);
  } else {
    escenario.sincronizar(reloj);
    tapables.actualizar(vista.camara.position, aro.position, dt);
    modelos.forEach((m) => m.actualizar(dt));
    vista.titulo(Z_TITULO);
    sol.target.position.set(0, 0, Z_TITULO);
  }
  sol.position.copy(sol.target.position).add({ x: 9, y: 24, z: -7 });
  confeti.actualizar(dt);
  render.render(escena, vista.camara);
}

// Depuración: estado mínimo consultable
window.__juego = {
  get fase() { return fase; },
  get nivel() { return nivel; },
  get memoria() { return { ...render.info.memory }; },
  get tiempo() { return carrera?.t ?? 0; },
  get corredores() {
    return (carrera?.corredores ?? []).map((c) => ({ nombre: c.nombre, personaje: c.personaje, x: c.x, y: c.y, z: c.z, tiempo: c.tiempo, golpes: c.golpes, caidas: c.caidas }));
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
  render.setAnimationLoop(cuadro);
}
arrancar().catch((e) => { console.error(e); $('cargando').textContent = 'No se pudo cargar el juego. Recarga la página.'; });
