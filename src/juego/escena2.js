// Mallas del nivel 2 «La Hora del Baño».
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mat, malla, lienzo } from './materiales.js';
import { cartel } from './escena.js';
import { META_Z, TRAMOS, AGUAS, POMPA, CHORRO, ANCHO } from './nivel2.js';

const TURQUESA = '#2fb6b3', CORAL = '#ff7a6b', AMARILLO = '#ffd23f', BLANCO = '#fbfdfd';

export function azulejos(a, b, repX, repZ) {
  const t = lienzo(64, 64, (g) => {
    g.fillStyle = '#eef8f8'; g.fillRect(0, 0, 64, 64);
    g.fillStyle = a; g.fillRect(2, 2, 28, 28); g.fillRect(34, 34, 28, 28);
    g.fillStyle = b; g.fillRect(34, 2, 28, 28); g.fillRect(2, 34, 28, 28);
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repX, repZ);
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.35 });
}

const caja = (s, material, opciones = {}) => malla(new THREE.BoxGeometry(s.hx * 2, s.hy * 2, s.hz * 2), material, { pos: [s.x, s.y, s.z], sombra: false, ...opciones });
const redonda = (w, h, d, color, r = 0.2, rug = 0.5) => malla(new RoundedBoxGeometry(w, h, d, 2, r), mat(color, rug));

function barco(s) {
  const g = new THREE.Group(), color = s.ruta < 0 ? CORAL : AMARILLO;
  if (s.clase === 'bandeja') {
    g.add(redonda(s.hx * 2, s.hy * 2, s.hz * 2, TURQUESA, 0.18, 0.3));
    for (const [x, z, w, d] of [[0, -1, 1, 0], [0, 1, 1, 0], [-1, 0, 0, 1], [1, 0, 0, 1]]) {
      const b = redonda(w ? s.hx * 2 : 0.22, 0.16, d ? s.hz * 2 : 0.22, BLANCO, 0.07);
      b.position.set(x * (s.hx - 0.11), s.hy + 0.02, z * (s.hz - 0.11)); g.add(b);
    }
  } else { // barquito: casco, cubierta y una vela pequeña en la popa
    g.add(redonda(s.hx * 2, s.hy * 2, s.hz * 2, color, 0.3, 0.4));
    const cubierta = redonda(s.hx * 1.7, 0.1, s.hz * 1.7, BLANCO, 0.05, 0.7); cubierta.position.y = s.hy - 0.02; g.add(cubierta);
    g.add(malla(new THREE.CylinderGeometry(0.06, 0.06, 1.3, 8), mat('#8a5a2e'), { pos: [s.hx - 0.25, s.hy + 0.65, -s.hz + 0.3] }));
    const vela = malla(new THREE.ConeGeometry(0.42, 0.8, 3), mat(TURQUESA, 0.8), { pos: [s.hx - 0.25, s.hy + 0.9, -s.hz + 0.3], esc: [1, 1, 0.15] });
    g.add(vela);
  }
  return g;
}

function chorro(e) {
  const g = new THREE.Group();
  const columna = new THREE.Mesh(new THREE.CylinderGeometry(e.r * 0.85, e.r, 4.5, 24, 1, true), new THREE.MeshBasicMaterial({ color: '#8fe3ff', transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false }));
  columna.position.y = 2.25;
  const marca = new THREE.Mesh(new THREE.RingGeometry(e.r - 0.25, e.r, 40), new THREE.MeshBasicMaterial({ color: CORAL, transparent: true }));
  marca.rotation.x = -Math.PI / 2; marca.position.y = 0.04;
  const flechas = new THREE.Group();
  for (let i = -1; i <= 1; i++) { // indican hacia dónde empuja
    const f = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.7, 3), marca.material);
    f.rotation.z = e.vx > 0 ? -Math.PI / 2 : Math.PI / 2; f.scale.z = 0.15; f.position.set(i * 0.9, 0.09, 0); flechas.add(f);
  }
  const cromo = mat('#eef4f7', 0.25, 0.35);
  const cabezal = new THREE.Group();
  cabezal.add(malla(new THREE.CylinderGeometry(e.r * 0.35, e.r * 0.6, 0.4, 24), cromo, { sombra: false, recibe: false, pos: [0, 6.4, 0] }));
  cabezal.add(malla(new THREE.CylinderGeometry(0.12, 0.12, 3, 10), cromo, { sombra: false, recibe: false, pos: [0, 8, 0] }));
  cabezal.userData.tapable = true;
  g.add(columna, marca, flechas, cabezal);
  g.position.set(e.x, 0, e.z);
  return { g, columna, marca, flechas };
}

function cepillo(p) {
  const g = new THREE.Group(), largo = p.cepillo.tipo === 'cruza' ? 2.6 : 3.5, centro = p.cepillo.tipo === 'cruza' ? 0 : 2.45;
  const rodillo = new THREE.Group();
  rodillo.add(malla(new THREE.CylinderGeometry(0.25, 0.25, largo + 0.3, 14), mat(BLANCO, 0.4), { rot: [Math.PI / 2, 0, 0] }));
  const n = 110, cerdas = new THREE.InstancedMesh(new THREE.ConeGeometry(0.07, 0.24, 5), mat(p.cepillo.tipo === 'cruza' ? TURQUESA : CORAL, 0.6), n);
  const o = new THREE.Object3D(), arriba = new THREE.Vector3(0, 1, 0), dir = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const a = i * 2.4;
    dir.set(Math.cos(a), Math.sin(a), 0);
    o.position.copy(dir).multiplyScalar(0.36); o.position.z = (i / (n - 1) - 0.5) * largo;
    o.quaternion.setFromUnitVectors(arriba, dir); o.updateMatrix(); cerdas.setMatrixAt(i, o.matrix);
  }
  cerdas.castShadow = true; cerdas.computeBoundingSphere();
  rodillo.add(cerdas); rodillo.position.z = centro; g.add(rodillo);
  if (p.cepillo.tipo === 'gira') g.add(malla(new THREE.CapsuleGeometry(0.14, 0.6, 4, 8), mat(AMARILLO), { pos: [0, 0, 0.45], rot: [Math.PI / 2, 0, 0] }));
  return { g, rodillo };
}

function arcoToallas() {
  const g = new THREE.Group();
  for (const s of [-1, 1]) {
    for (let i = 0; i < 6; i++) g.add(malla(new THREE.CylinderGeometry(0.75, 0.75, 0.85, 20), mat([CORAL, BLANCO, TURQUESA][i % 3], 0.95), { pos: [s * 6.5, 0.43 + i * 0.87, 0] }));
  }
  const t = lienzo(1024, 160, (c) => {
    c.fillStyle = TURQUESA; c.fillRect(0, 0, 1024, 160); c.fillStyle = AMARILLO; c.fillRect(0, 12, 1024, 14); c.fillRect(0, 134, 1024, 14);
    c.fillStyle = BLANCO; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = 'bold 100px "Trebuchet MS", sans-serif'; c.fillText('¡META!', 512, 82);
  });
  const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.95 });
  g.add(malla(new THREE.PlaneGeometry(12.4, 1.9), m, { recibe: false, pos: [0, 4.4, -0.01], rot: [0, Math.PI, 0] }));
  g.add(malla(new THREE.PlaneGeometry(12.4, 1.9), m, { sombra: false, recibe: false, pos: [0, 4.4, 0.01] }));
  g.add(malla(new THREE.CapsuleGeometry(0.16, 12.6, 4, 10), mat('#c9d4da', 0.2, 0.8), { pos: [0, 5.45, 0], rot: [0, 0, Math.PI / 2] }));
  g.add(malla(new THREE.PlaneGeometry(ANCHO, 1.4), azulejos('#23435a', '#23435a', 8, 1), { sombra: false, pos: [0, 0.02, 0], rot: [-Math.PI / 2, 0, 0] }));
  g.position.z = META_Z; g.userData.tapable = true;
  return g;
}

export function crearEscenario2(mundo) {
  const raiz = new THREE.Group(), vivos = [], dinamicos = [], chorros = [], cepillos = [];
  const esfera = new THREE.SphereGeometry(1, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2);
  for (const s of mundo.solidos) {
    let o;
    const rep = [(s.hx * 2) / 3, (s.hz * 2) / 3];
    if (s.clase === 'alfombrilla') {
      o = caja(s, mat(CORAL, 1));
      for (let i = 0; i < 6; i++) raiz.add(malla(new THREE.BoxGeometry(ANCHO - 1, 0.02, 0.5), mat(i % 2 ? BLANCO : AMARILLO, 1), { sombra: false, pos: [0, 0.005, s.z - s.hz + 2 + i * 3.4] }));
    } else if (s.clase === 'azulejo') o = caja(s, azulejos('#9fdcd8', '#d8f1ef', ...rep));
    else if (s.clase === 'repisa') {
      o = caja(s, azulejos(s.y > 1 ? '#ffe08a' : '#8fd4d1', BLANCO, rep[0], rep[1]));
      const canto = redonda(s.hx * 2, 0.3, 0.3, BLANCO, 0.14); canto.position.set(0, s.y + s.hy - 0.15, s.z - s.hz + 0.1); raiz.add(canto);
    } else if (s.clase === 'esponja') {
      o = new THREE.Group();
      const cuerpo = redonda(s.hx * 2 - 0.1, 0.5, s.hz * 2, [AMARILLO, CORAL, AMARILLO][s.indice], 0.18, 1);
      o.add(cuerpo);
      for (let i = 0; i < 9; i++) o.add(malla(new THREE.CircleGeometry(0.09 + (i % 3) * 0.04, 10), mat('#c99222', 1), { sombra: false, pos: [((i % 3) - 1) * 1 + (i % 2) * 0.2, 0.255, (Math.floor(i / 3) - 1) * 0.7], rot: [-Math.PI / 2, 0, 0] }));
      o.position.set(s.x, s.y, s.z);
    } else if (s.clase === 'tobogan') {
      const largo = Math.hypot(s.hz * 2, s.y1 - s.y0);
      o = new THREE.Group();
      o.add(malla(new THREE.BoxGeometry(s.hx * 2, 0.4, largo), mat(TURQUESA, 0.15), { sombra: false, pos: [0, -0.2, 0] }));
      for (const x of [-3.8, 0, 3.8]) o.add(malla(new THREE.BoxGeometry(0.5, 0.02, largo), mat(BLANCO, 0.2), { sombra: false, pos: [x, 0.005, 0] }));
      o.position.set(s.x, s.y, s.z); o.rotation.x = -Math.atan2(s.y1 - s.y0, s.hz * 2);
    } else if (s.clase === 'barco' || s.clase === 'bandeja') { o = barco(s); o.position.set(s.x, s.y, s.z); dinamicos.push([o, s]); }
    else if (s.clase === 'pompa') {
      o = new THREE.Group();
      o.add(malla(new THREE.CylinderGeometry(s.r, s.r, 0.12, 30), new THREE.MeshStandardMaterial({ color: '#d9f4ff', roughness: 0.05, transparent: true, opacity: 0.85 }), { sombra: false, pos: [0, s.hy - 0.07, 0] }));
      o.add(malla(esfera, new THREE.MeshStandardMaterial({ color: '#bfe9ff', roughness: 0.02, metalness: 0.3, transparent: true, opacity: 0.45, depthWrite: false }), { sombra: false, recibe: false, pos: [0, s.hy, 0], rot: [Math.PI, 0, 0], esc: [s.r, 0.7, s.r] }));
      o.add(malla(new THREE.TorusGeometry(s.r, 0.06, 8, 36), mat('#f3c9f0', 0.1, 0.4), { sombra: false, pos: [0, s.hy - 0.02, 0], rot: [Math.PI / 2, 0, 0] }));
      o.position.set(s.x, s.y, s.z); dinamicos.push([o, s]);
    } else if (s.clase === 'borde') {
      o = new THREE.Group();
      o.add(redonda(s.hx * 2, s.hy * 2, s.hz * 2, BLANCO, 0.18, 0.3)); o.position.set(s.x, s.y, s.z);
    } else if (s.clase === 'pasarela') {
      o = caja(s, mat('#c98e55', 0.8));
      for (let z = s.z - s.hz; z < s.z + s.hz; z += 1.6) raiz.add(malla(new THREE.BoxGeometry(s.hx * 2, 0.02, 0.12), mat('#8a5a2e', 0.9), { sombra: false, pos: [s.x, 0.005, z] }));
    } else if (s.clase === 'jabon') {
      o = redonda(s.hx * 2, s.hy * 2, s.hz * 2, '#f7b7c8', 0.45, 0.25); o.position.set(s.x, s.y, s.z); o.userData.tapable = true;
    } else if (s.clase === 'eje') {
      o = malla(new THREE.CylinderGeometry(s.r, s.r + 0.12, s.hy * 2, 16), mat(AMARILLO, 0.3), { pos: [s.x, s.y, s.z] }); o.userData.tapable = true;
    }
    if (o) raiz.add(o);
  }
  for (const p of mundo.peligros) {
    const c = cepillo(p);
    c.g.position.set(p.cepillo.tipo === 'gira' ? p.cepillo.x : 0, p.y, p.cepillo.z);
    raiz.add(c.g); cepillos.push([c, p]);
  }
  for (const e of mundo.empujes) { const c = chorro(e); raiz.add(c.g); chorros.push([c, e]); }
  for (const a of AGUAS) {
    raiz.add(malla(new THREE.PlaneGeometry(19, a.z1 - a.z0), new THREE.MeshStandardMaterial({ color: '#39c3d6', roughness: 0.08, transparent: true, opacity: 0.88 }), { sombra: false, pos: [0, -0.55, (a.z0 + a.z1) / 2], rot: [-Math.PI / 2, 0, 0] }));
    for (const z of [a.z0, a.z1]) raiz.add(malla(new THREE.PlaneGeometry(19, 5.4), azulejos('#8fd4d1', '#b8e6e4', 7, 2), { sombra: false, pos: [0, -3.4, z + (z === a.z0 ? 0.02 : -0.02)], rot: [0, z === a.z0 ? 0 : Math.PI, 0] }));
  }
  for (let i = 1; i < TRAMOS.length - 1; i++) {
    const z = TRAMOS[i].z - 0.2;
    raiz.add(cartel(TRAMOS[i].nombre, z, 0));
  }
  raiz.add(arcoToallas());

  return {
    raiz, mundo,
    /** `estado` = mundo de la carrera, de donde salen barcos y pompas (dependen de quién pisa). */
    sincronizar(t, estado) {
      mundo.actualizar(t);
      for (const [o, s] of dinamicos) {
        const q = estado ? estado.porId[s.id] : s;
        o.position.x = s.x;
        o.visible = q.y > -50;
        if (o.visible) o.position.y = q.y;
        if (s.clase === 'pompa') { // tiembla antes de reventar y crece al volver
          const k = q.cuenta >= 0 ? q.cuenta / POMPA.aguanta : 0;
          o.scale.setScalar(1 - 0.08 * k * (1 + Math.sin(q.cuenta * 60)));
        }
      }
      for (const [c, p] of cepillos) {
        if (p.cepillo.tipo === 'cruza') { c.g.position.x = p.x; c.rodillo.rotation.z = -p.x / p.r; }
        else { c.g.rotation.y = p.ang; c.rodillo.rotation.z = p.ang * 4; }
      }
      for (const [c, e] of chorros) {
        c.columna.visible = e.activo;
        c.columna.scale.x = c.columna.scale.z = 1 + 0.05 * Math.sin(t * 30);
        c.marca.material.opacity = e.activo ? 1 : e.aviso ? 0.55 + 0.45 * Math.sin(t * 14) : 0.22;
        c.flechas.visible = e.activo || e.aviso;
      }
    },
  };
}
