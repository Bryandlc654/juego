import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { PERSONAJES, ANIMACIONES, crearPersonaje } from './personajes.js';

// ?p=lumo&anim=correr abre un personaje; ?todos=1 los muestra juntos; &t=0.3 congela; &giro=90 rota
const q = new URLSearchParams(location.search), $ = (id) => document.getElementById(id);
const todos = q.has('todos');
const render = new THREE.WebGLRenderer({ antialias: true });
render.setPixelRatio(Math.min(devicePixelRatio, 2));
render.shadowMap.enabled = true;
render.toneMapping = THREE.NeutralToneMapping;
document.body.prepend(render.domElement);

const escena = new THREE.Scene();
escena.background = new THREE.Color('#f6e7c8');
escena.environment = new THREE.PMREMGenerator(render).fromScene(new RoomEnvironment(), 0.04).texture;
escena.environmentIntensity = 0.55;
const sol = new THREE.DirectionalLight('#fff3dc', 2.2);
sol.position.set(2.5, 5, 4); sol.castShadow = true; sol.shadow.mapSize.set(2048, 2048);
Object.assign(sol.shadow.camera, { left: -3, right: 3, top: 3, bottom: -2 });
sol.shadow.normalBias = 0.02; sol.shadow.radius = 5;
escena.add(sol);
const piso = new THREE.Mesh(new THREE.CircleGeometry(30, 64), new THREE.ShadowMaterial({ opacity: 0.18 }));
piso.rotation.x = -Math.PI / 2; piso.receiveShadow = true; escena.add(piso);

const camara = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
const control = new OrbitControls(camara, render.domElement);
control.enableDamping = true; control.enablePan = false; control.maxPolarAngle = 1.6; control.minDistance = 2.5; control.maxDistance = 12;
control.target.set(0, 0.78, 0);
function ajustar() {
  const w = innerWidth, h = innerHeight; render.setSize(w, h); camara.aspect = w / h; camara.updateProjectionMatrix();
}
addEventListener('resize', ajustar); ajustar();
camara.position.set(0, 1.35, Math.max(todos ? 6 : 4.9, (todos ? 10 : 3.4) / camara.aspect));

let vivos = [], anim = ANIMACIONES.includes(q.get('anim')) ? q.get('anim') : 'reposo', pedido = 0;
async function mostrar(ids) {
  const n = ++pedido, nuevos = await Promise.all(ids.map((id) => crearPersonaje(id)));
  if (n !== pedido) return;
  vivos.forEach((v) => escena.remove(v.objeto)); vivos = nuevos;
  vivos.forEach((v, i) => {
    v.objeto.position.x = (i - (ids.length - 1) / 2) * 1.35;
    v.objeto.rotation.y = THREE.MathUtils.degToRad(+(q.get('giro') ?? (todos ? 0 : 20)));
    escena.add(v.objeto); v.animar(anim);
    if (q.has('t')) v.actualizar(+q.get('t'));
  });
}
function elegir(id) {
  const p = PERSONAJES.find((x) => x.id === id) ?? PERSONAJES[0];
  $('nombre').textContent = todos ? 'Corredores' : p.nombre; $('especie').textContent = todos ? '' : p.especie;
  marcar($('corredores'), todos ? null : p.id);
  mostrar(todos ? PERSONAJES.map((x) => x.id) : [p.id]);
}
const marcar = (el, v) => [...el.children].forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === v));
const boton = (el, v, txt, fn) => { const b = document.createElement('button'); b.dataset.v = v; b.textContent = txt; b.onclick = fn; el.append(b); return b; };
for (const a of ANIMACIONES) boton($('anims'), a, a[0].toUpperCase() + a.slice(1), () => { anim = a; marcar($('anims'), a); vivos.forEach((v) => v.animar(a)); });
for (const p of PERSONAJES) boton($('corredores'), p.id, p.nombre, () => (todos ? (location.search = `?p=${p.id}`) : elegir(p.id))).style.setProperty('--c', p.color);
marcar($('anims'), anim); elegir(q.get('p'));

let antes = performance.now();
render.setAnimationLoop((ahora) => {
  const dt = Math.min((ahora - antes) / 1000, 0.05); antes = ahora;
  if (!q.has('t')) vivos.forEach((v) => v.actualizar(dt));
  control.update(); render.render(escena, camara);
});
