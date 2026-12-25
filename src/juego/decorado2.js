// Decorado del baño: paredes de la bañera, frascos, jabones, cepillos de dientes y burbujas.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mat, malla, lienzo } from './materiales.js';
import { azulejos } from './escena2.js';
import { crearAzar } from './simulacion.js';

const PISO = -6;

function frasco(color, tapa, texto, x, z, alto = 9) {
  const g = new THREE.Group();
  g.add(malla(new RoundedBoxGeometry(4.4, alto, 3, 4, 1.2), mat(color, 0.2), { sombra: false, pos: [0, alto / 2, 0] }));
  g.add(malla(new THREE.CylinderGeometry(0.8, 0.8, 1.4, 20), mat(tapa, 0.3), { sombra: false, pos: [0, alto + 0.6, 0] }));
  const t = lienzo(256, 160, (c) => {
    c.fillStyle = '#fbfdfd'; c.beginPath(); c.roundRect(4, 4, 248, 152, 40); c.fill();
    c.fillStyle = '#23435a'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = 'bold 46px "Trebuchet MS", sans-serif'; c.fillText(texto, 128, 82, 220);
  });
  g.add(malla(new THREE.PlaneGeometry(3, 1.9), new THREE.MeshStandardMaterial({ map: t, transparent: true }), { sombra: false, pos: [0, alto * 0.5, 1.52] }));
  g.position.set(x, PISO, z); g.rotation.y = x < 0 ? 2.3 : -2.3;
  g.userData.tapable = true;
  return g;
}

function cepilloDientes(color, x, z, giro) {
  const g = new THREE.Group();
  g.add(malla(new THREE.CapsuleGeometry(0.5, 9, 6, 12), mat(color, 0.25), { sombra: false, rot: [0, 0, Math.PI / 2] }));
  g.add(malla(new RoundedBoxGeometry(2.6, 1.2, 1.1, 2, 0.2), mat('#fbfdfd', 0.8), { sombra: false, pos: [4, 0.8, 0] }));
  g.position.set(x, PISO + 0.6, z); g.rotation.y = giro;
  return g;
}

export function crearDecorado2() {
  const g = new THREE.Group(), azar = crearAzar(212);
  g.add(malla(new THREE.PlaneGeometry(240, 520), azulejos('#5cc4c0', '#7fd2ce', 40, 86), { sombra: false, recibe: false, pos: [0, PISO, 180], rot: [-Math.PI / 2, 0, 0] }));
  // paredes bajas de la bañera, con borde redondeado (bajas para no tapar la vista)
  for (const s of [-1, 1]) {
    for (let z = 14; z < 342; z += 16.4) {
      g.add(malla(new THREE.BoxGeometry(0.8, 6, 16.4), mat('#fbfdfd', 0.15), { sombra: false, pos: [s * 10.2, PISO + 3, z + 8.2] }));
      g.add(malla(new THREE.CapsuleGeometry(0.65, 15.2, 6, 12), mat('#fbfdfd', 0.12), { sombra: false, pos: [s * 10.3, 0.1, z + 8.2], rot: [Math.PI / 2, 0, 0] }));
    }
  }
  const m = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 16, 12), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.03, metalness: 0.35, transparent: true, opacity: 0.4, depthWrite: false }), 220);
  const o = new THREE.Object3D();
  for (let i = 0; i < 220; i++) { // espuma y burbujas fuera del recorrido
    o.position.set((azar() < 0.5 ? -1 : 1) * (11.5 + azar() * 24), PISO + azar() * azar() * 9, -10 + azar() * 400);
    o.scale.setScalar(0.3 + azar() * 1.1); o.updateMatrix(); m.setMatrixAt(i, o.matrix);
  }
  m.computeBoundingSphere(); g.add(m);
  g.add(frasco('#ff7a6b', '#ffd23f', 'Champú', -17, 30), frasco('#2fb6b3', '#fbfdfd', 'Gel', 18, 100, 11), frasco('#ffd23f', '#2fb6b3', 'Espuma', -18, 175),
    frasco('#ff7a6b', '#fbfdfd', 'Sales', 17, 250, 8), frasco('#2fb6b3', '#ff7a6b', 'Loción', -16, 320), frasco('#ffd23f', '#ff7a6b', 'Champú', 16, 372, 11));
  g.add(cepilloDientes('#ff7a6b', 17, 45, 1.2), cepilloDientes('#ffd23f', -18, 110, -1.9), cepilloDientes('#2fb6b3', 19, 190, 1.8), cepilloDientes('#ff7a6b', -17, 270, 1.1));
  for (let i = 0; i < 10; i++) {
    const pastilla = malla(new RoundedBoxGeometry(4, 1.6, 2.8, 4, 0.75), mat(['#f7b7c8', '#fff0b8', '#b7ead9'][i % 3], 0.3), { sombra: false, pos: [(i % 2 ? 1 : -1) * (13 + azar() * 9), PISO + 0.8, 15 + i * 36], rot: [0, azar() * 3, 0] });
    g.add(pastilla);
  }
  return g;
}
