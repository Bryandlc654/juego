// Decorado grande alrededor del recorrido. Lo repetido va con InstancedMesh.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mat, malla, cuadros, lienzo } from './materiales.js';
import { crearAzar } from './simulacion.js';

const PISO = -6;

function taza(color, x, z, esc = 1) {
  const g = new THREE.Group();
  const perfil = [[0, 0], [2.4, 0], [3, 0.4], [3.3, 6], [3, 6], [2.75, 0.8], [0, 0.6]].map(([a, b]) => new THREE.Vector2(a, b));
  g.add(malla(new THREE.LatheGeometry(perfil, 32), mat(color, 0.25), { sombra: false }));
  g.add(malla(new THREE.CircleGeometry(2.95, 32), mat('#7a4522', 0.2), { sombra: false, pos: [0, 5.3, 0], rot: [-Math.PI / 2, 0, 0] }));
  g.add(malla(new THREE.TorusGeometry(1.7, 0.45, 10, 24, Math.PI), mat(color, 0.25), { sombra: false, pos: [x < 0 ? -3.2 : 3.2, 3.2, 0], rot: [0, 0, x < 0 ? Math.PI / 2 : -Math.PI / 2] }));
  g.position.set(x, PISO, z); g.scale.setScalar(esc);
  g.userData.tapable = true;
  return g;
}

function frasco(x, z) {
  const g = new THREE.Group();
  g.add(malla(new THREE.CylinderGeometry(3.2, 3.2, 8, 28), new THREE.MeshStandardMaterial({ color: '#c02a55', roughness: 0.12 }), { sombra: false, pos: [0, 4, 0] }));
  g.add(malla(new THREE.CylinderGeometry(3.45, 3.45, 1.2, 28), mat('#ffc93c', 0.35, 0.4), { sombra: false, pos: [0, 8.6, 0] }));
  const t = lienzo(256, 128, (c) => {
    c.fillStyle = '#fff0d9'; c.fillRect(0, 0, 256, 128); c.fillStyle = '#8a1f45'; c.textAlign = 'center';
    c.font = 'bold 40px "Trebuchet MS", sans-serif'; c.fillText('Mermelada', 128, 58); c.font = '30px "Trebuchet MS", sans-serif'; c.fillText('de la casa', 128, 100);
  });
  g.add(malla(new THREE.CylinderGeometry(3.23, 3.23, 3.4, 28, 1, true, Math.PI - 1.2, 2.4), new THREE.MeshStandardMaterial({ map: t, roughness: 0.8 }), { sombra: false, pos: [0, 4, 0] }));
  g.position.set(x, PISO, z); g.rotation.y = x < 0 ? -1.9 : 1.9;
  g.userData.tapable = true;
  return g;
}

function cajaCereal(color, x, z, giro) {
  const t = lienzo(256, 384, (c) => {
    c.fillStyle = color; c.fillRect(0, 0, 256, 384);
    c.fillStyle = '#fff6e4'; c.textAlign = 'center'; c.font = 'bold 58px "Trebuchet MS", sans-serif'; c.fillText('AROS', 128, 90); c.fillText('CRUJI', 128, 150);
    c.strokeStyle = '#ffc93c'; c.lineWidth = 20;
    for (const [a, b] of [[70, 230], [160, 270], [100, 320], [200, 200]]) { c.beginPath(); c.arc(a, b, 28, 0, 7); c.stroke(); }
  });
  const lado = mat(color, 0.8), cara = new THREE.MeshStandardMaterial({ map: t, roughness: 0.8 });
  const caja = malla(new THREE.BoxGeometry(5, 8, 2), [lado, lado, lado, lado, cara, cara], { sombra: false, pos: [x, PISO + 4, z], rot: [0, giro, 0] });
  caja.userData.tapable = true;
  return caja;
}

function instancias(geo, material, n, colocar) {
  const m = new THREE.InstancedMesh(geo, material, n), o = new THREE.Object3D(), c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const col = colocar(o, i);
    o.updateMatrix(); m.setMatrixAt(i, o.matrix);
    if (col) m.setColorAt(i, c.set(col));
  }
  m.computeBoundingSphere();
  return m;
}

export function crearDecorado() {
  const g = new THREE.Group(), azar = crearAzar(77);
  g.add(malla(new THREE.PlaneGeometry(240, 460), cuadros('#e9b96e', 40, 76), { sombra: false, recibe: false, pos: [0, PISO, 150], rot: [-Math.PI / 2, 0, 0] }));
  const lado = () => (azar() < 0.5 ? -1 : 1);
  const cerca = (o) => o.position.set(lado() * (11 + azar() * 22), 0, -10 + azar() * 340);

  // aros de cereal desparramados
  const colores = ['#f2a81d', '#e4644f', '#8fbf5a', '#f6c945'];
  g.add(instancias(new THREE.TorusGeometry(0.8, 0.34, 8, 18), mat('#ffffff', 0.85), 260, (o, i) => {
    cerca(o); o.position.y = PISO + 0.34; o.rotation.set(Math.PI / 2 + (azar() - 0.5) * 0.5, 0, azar() * 6); return colores[i % 4];
  }));
  // fresas y arándanos
  const sitios = Array.from({ length: 44 }, () => { const o = new THREE.Object3D(); cerca(o); return [o.position.x, o.position.z, 0.8 + azar() * 0.9]; });
  g.add(instancias(new THREE.ConeGeometry(1.1, 2.2, 14), mat('#d92f45', 0.45), sitios.length, (o, i) => {
    const [x, z, e] = sitios[i]; o.position.set(x, PISO + 1.1 * e, z); o.rotation.set(Math.PI, 0, 0); o.scale.setScalar(e);
  }));
  g.add(instancias(new THREE.SphereGeometry(1.1, 14, 8), mat('#d92f45', 0.45), sitios.length, (o, i) => {
    const [x, z, e] = sitios[i]; o.position.set(x, PISO + 2.2 * e, z); o.scale.set(e, e * 0.55, e);
  }));
  g.add(instancias(new THREE.ConeGeometry(0.85, 0.4, 6), mat('#4f8a3a', 0.8), sitios.length, (o, i) => {
    const [x, z, e] = sitios[i]; o.position.set(x, PISO + 2.75 * e, z); o.scale.setScalar(e);
  }));
  g.add(instancias(new THREE.SphereGeometry(0.75, 14, 10), mat('#4b55a6', 0.5), 90, (o) => { cerca(o); o.position.y = PISO + 0.7; }));

  g.add(taza('#5a8fd6', -16, 8, 1.2), taza('#e4644f', 17, 60), taza('#8fbf5a', -18, 150, 1.3), taza('#ffc93c', 16, 205), taza('#a99af0', -17, 268), taza('#5a8fd6', 18, 318, 1.2));
  g.add(frasco(15, 24), frasco(-15, 100), frasco(16, 252), frasco(-13, 316));
  g.add(cajaCereal('#0f8f8c', 19, 112, -0.6), cajaCereal('#5b2bd6', -19, 205, 0.6), cajaCereal('#d92f45', 14, 165, -0.4), cajaCereal('#0f8f8c', 0, 345, Math.PI));
  // libros que sostienen la rampa de las naranjas
  const libros = ['#5b2bd6', '#0f8f8c', '#d92f45', '#f29a38'];
  for (let i = 0; i < 4; i++) {
    const h = 1.2 + i * 1.2;
    for (let k = 0; k * 1.2 < h + 4.6; k++) g.add(malla(new RoundedBoxGeometry(10 - (k % 2) * 0.6, 1.15, 9, 2, 0.15), mat(libros[(i + k) % 4], 0.8), { sombra: false, pos: [(k % 2) * 0.3, PISO + 0.6 + k * 1.2, 80 + i * 10 - (i === 3 ? 1 : 0)] }));
  }
  return g;
}
