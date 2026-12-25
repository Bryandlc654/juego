// Mallas del recorrido. Los obstáculos móviles se sincronizan con el mundo de la física.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mat, malla, cuadros, lienzo } from './materiales.js';
import { META_Z, TRAMOS, RIO } from './nivel1.js';

const TELA = '#e4644f';

function bloque(s, material) {
  return malla(new THREE.BoxGeometry(s.hx * 2, s.hy * 2, s.hz * 2), material, { pos: [s.x, s.y, s.z], sombra: false });
}

function rampa(s) {
  const largo = Math.hypot(s.hz * 2, s.y1 - s.y0), ang = -Math.atan2(s.y1 - s.y0, s.hz * 2);
  const g = new THREE.Group();
  g.add(malla(new THREE.BoxGeometry(s.hx * 2, 0.4, largo), cuadros(s.y1 > s.y0 ? '#f29a38' : '#8fbf5a', (s.hx * 2) / 3, largo / 3), { sombra: false }));
  g.children[0].position.y = -0.2;
  g.position.set(s.x, s.y, s.z); g.rotation.x = ang;
  return g;
}

function tostada(s) {
  const g = new THREE.Group();
  g.add(malla(new RoundedBoxGeometry(s.hx * 2, s.hy * 2, s.hz * 2, 3, 0.22), mat('#a9611f', 0.85)));
  const miga = malla(new RoundedBoxGeometry(s.hx * 2 - 0.45, 0.12, s.hz * 2 - 0.45, 2, 0.06), mat('#f2c46b', 0.95), { sombra: false });
  miga.position.y = s.hy - 0.04; g.add(miga);
  return g;
}

const chispa = new THREE.SphereGeometry(0.16, 8, 6);
function galleta(s) {
  const g = new THREE.Group();
  g.add(malla(new THREE.CylinderGeometry(s.r, s.r * 0.93, s.hy * 2, 28), mat(s.ruta < 0 ? '#d99a4e' : '#c9863c', 0.9)));
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4 + s.fila, d = s.r * (0.2 + 0.68 * ((i * 0.37) % 1));
    g.add(malla(chispa, mat('#4a2715', 0.6), { sombra: false, pos: [Math.cos(a) * d, s.hy - 0.03, Math.sin(a) * d], esc: [1, 0.45, 1] }));
  }
  return g;
}

function terron(s) {
  return malla(new RoundedBoxGeometry(s.hx * 2, s.hy * 2, s.hz * 2, 2, 0.14), mat('#fffaf2', 0.95), { pos: [s.x, s.y, s.z], rot: [0, s.giro, 0] });
}

function cuchara(p) {
  const g = new THREE.Group(), metal = mat('#c9ced8', 0.25, 0.85);
  g.add(malla(new THREE.CapsuleGeometry(0.2, 3, 6, 12), metal, { pos: [0, 0, 2.2], rot: [Math.PI / 2, 0, 0] }));
  g.add(malla(new THREE.SphereGeometry(1, 20, 14), metal, { pos: [0, 0, 4.15], esc: [0.55, 0.28, 0.75] }));
  g.add(malla(new THREE.SphereGeometry(0.3, 14, 10), mat('#e4644f', 0.5), {}));
  g.position.set(p.eje.x, p.y, p.eje.z);
  if (p.invierte) { // las que cambian de sentido: mango dorado y anillo que parpadea antes de frenar
    g.children[0].material = mat('#e9a825', 0.3, 0.6);
    const aviso = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.14, 8, 40), new THREE.MeshBasicMaterial({ color: '#d92f45' }));
    aviso.rotation.x = Math.PI / 2; aviso.position.y = -0.38; aviso.visible = false;
    g.add(aviso); g.userData.aviso = aviso;
  }
  return g;
}

function naranja(p) {
  const g = new THREE.Group();
  g.add(malla(new THREE.IcosahedronGeometry(p.r, 3), mat('#ff8c1a', 0.55)));
  g.add(malla(new THREE.SphereGeometry(0.13, 10, 8), mat('#5c8a2c', 0.8), { sombra: false, pos: [0, p.r - 0.03, 0], esc: [1, 0.5, 1] }));
  g.add(malla(new THREE.SphereGeometry(0.3, 10, 8), mat('#6fa83a', 0.7), { sombra: false, pos: [0.28, p.r - 0.02, 0], esc: [1, 0.12, 0.45] }));
  for (const s of [-1, 1]) g.add(malla(new THREE.SphereGeometry(0.1, 8, 6), mat('#e2740c', 0.6), { sombra: false, pos: [s * (p.r - 0.04), 0, 0], esc: [0.4, 1, 1] }));
  return g;
}

export function cartel(texto, z, y) {
  const t = lienzo(512, 128, (g) => {
    g.fillStyle = '#fffaf0'; g.beginPath(); g.roundRect(4, 4, 504, 120, 28); g.fill();
    g.fillStyle = '#2a2140'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = 'bold 54px "Trebuchet MS", sans-serif'; g.fillText(texto, 256, 68, 480);
  });
  const g = new THREE.Group();
  g.add(malla(new THREE.PlaneGeometry(3.6, 0.9), new THREE.MeshBasicMaterial({ map: t }), { sombra: false, recibe: false, pos: [0, 1.9, -0.09], rot: [0, Math.PI, 0] }));
  g.add(malla(new THREE.CylinderGeometry(0.07, 0.07, 2, 8), mat('#8a5a2e'), { pos: [0, 0.7, 0] }));
  g.position.set(6.4, y, z);
  g.userData.tapable = true;
  return g;
}

function arco() {
  const g = new THREE.Group(), metal = mat('#c9ced8', 0.3, 0.8);
  for (const s of [-1, 1]) { // dos tenedores como postes
    const t = new THREE.Group();
    t.add(malla(new THREE.CapsuleGeometry(0.28, 4.4, 6, 12), metal, { pos: [0, 2.4, 0] }));
    t.add(malla(new RoundedBoxGeometry(1.1, 0.5, 0.35, 2, 0.14), metal, { pos: [0, 5, 0] }));
    for (let i = 0; i < 4; i++) t.add(malla(new THREE.CapsuleGeometry(0.09, 1, 4, 8), metal, { pos: [-0.42 + i * 0.28, 5.7, 0] }));
    t.position.x = s * 6.3; g.add(t);
  }
  const tela = lienzo(1024, 160, (c) => {
    c.fillStyle = '#e4644f'; c.fillRect(0, 0, 1024, 160);
    c.fillStyle = '#fff6e4'; for (let i = 0; i < 1024; i += 64) { c.fillRect(i, 0, 32, 18); c.fillRect(i + 32, 142, 32, 18); }
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = 'bold 100px "Trebuchet MS", sans-serif'; c.fillText('¡META!', 512, 84);
  });
  const m = new THREE.MeshStandardMaterial({ map: tela, roughness: 0.9 });
  g.add(malla(new THREE.PlaneGeometry(12, 1.9), m, { recibe: false, pos: [0, 4.1, -0.01], rot: [0, Math.PI, 0] }));
  g.add(malla(new THREE.PlaneGeometry(12, 1.9), m, { sombra: false, recibe: false, pos: [0, 4.1, 0.01] }));
  const linea = lienzo(256, 32, (c) => { for (let i = 0; i < 16; i++) for (let j = 0; j < 2; j++) { c.fillStyle = (i + j) % 2 ? '#2a2140' : '#fffaf0'; c.fillRect(i * 16, j * 16, 16, 16); } });
  g.add(malla(new THREE.PlaneGeometry(11.4, 1.4), new THREE.MeshStandardMaterial({ map: linea, roughness: 0.9 }), { sombra: false, pos: [0, 0.02, 0], rot: [-Math.PI / 2, 0, 0] }));
  g.position.z = META_Z;
  g.userData.tapable = true;
  return g;
}

/** Construye el recorrido a partir de un mundo propio (para interpolar los obstáculos al dibujar). */
export function crearEscenario(mundo) {
  const raiz = new THREE.Group(), vivos = [];
  for (const s of mundo.solidos) {
    let o;
    if (s.clase === 'mantel') o = bloque(s, cuadros(TELA, (s.hx * 2) / 3, (s.hz * 2) / 3));
    else if (s.clase === 'rampa') o = rampa(s);
    else if (s.clase === 'mantequilla') o = bloque(s, new THREE.MeshStandardMaterial({ color: '#ffd84a', roughness: 0.18 }));
    else if (s.clase === 'tostada') { o = tostada(s); o.position.set(s.x, s.y, s.z); if (s.mover) vivos.push([o, s]); }
    else if (s.clase === 'galleta') { o = galleta(s); o.position.set(s.x, s.y, s.z); vivos.push([o, s]); }
    else if (s.clase === 'terron') o = terron(s);
    else if (s.clase === 'eje') { // plato con el eje de la cuchara
      o = new THREE.Group();
      o.add(malla(new THREE.CylinderGeometry(s.r, s.r + 0.1, s.hy * 2, 16), mat('#7fb8c9', 0.3), { pos: [0, 0, 0] }));
      o.add(malla(new THREE.CylinderGeometry(3.4, 3.2, 0.06, 40), mat('#fdfbf5', 0.25), { sombra: false, pos: [0, -0.48, 0] }));
      o.add(malla(new THREE.TorusGeometry(2.9, 0.07, 8, 48), mat('#5a8fd6', 0.4), { sombra: false, pos: [0, -0.45, 0], rot: [Math.PI / 2, 0, 0] }));
      o.position.set(s.x, s.y, s.z);
    }
    if (s.clase === 'terron' || s.clase === 'eje') (s.clase === 'eje' ? o.children[0] : o).userData.tapable = true;
    if (o) raiz.add(o);
  }
  for (const p of mundo.peligros) {
    const o = p.clase === 'naranja' ? naranja(p) : cuchara(p);
    raiz.add(o); vivos.push([o, p]);
  }
  // leche del río, con borde de la fuente
  const largo = RIO.z1 - RIO.z0;
  const leche = malla(new THREE.PlaneGeometry(18, largo, 1, 1), new THREE.MeshStandardMaterial({ color: '#e6eefb', roughness: 0.15 }), { sombra: false, pos: [0, -0.55, (RIO.z0 + RIO.z1) / 2], rot: [-Math.PI / 2, 0, 0] });
  raiz.add(leche);
  for (const s of [-1, 1]) raiz.add(malla(new RoundedBoxGeometry(0.8, 1.4, largo, 3, 0.35), mat('#5a8fd6', 0.3), { sombra: false, pos: [s * 9.4, -0.6, (RIO.z0 + RIO.z1) / 2] }));
  // carteles de tramo
  for (let i = 1; i < TRAMOS.length - 1; i++) raiz.add(cartel(TRAMOS[i].nombre, TRAMOS[i].z - 0.2, 0));
  raiz.add(arco());

  return {
    raiz, mundo,
    sincronizar(t) {
      mundo.actualizar(t);
      for (const [o, d] of vivos) {
        if (d.clase === 'cuchara') {
          o.rotation.y = d.ang;
          if (d.invierte) {
            o.userData.aviso.visible = d.aviso && Math.floor(t * 8) % 2 === 0;
            o.userData.aviso.scale.setScalar(1 + 0.12 * Math.sin(t * 16));
          }
        } else {
          o.position.set(d.x, d.y, d.z);
          if (d.clase === 'naranja') {
            o.visible = d.y > -50; o.rotation.x = -d.recorrido / d.r;
            // mientras es inofensiva, parpadea y crece en lo alto
            o.scale.setScalar(d.inofensivo ? 0.75 + 0.25 * Math.abs(Math.sin(t * 9)) : 1);
          }
        }
      }
    },
  };
}
