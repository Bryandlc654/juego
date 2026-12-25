import * as THREE from 'three';

const cache = new Map();
/** Al cambiar de nivel se olvidan los materiales compartidos (ya liberados). */
export const vaciarMateriales = () => cache.clear();
export function mat(color, rugosidad = 0.7, metal = 0) {
  const k = `${color}|${rugosidad}|${metal}`;
  if (!cache.has(k)) cache.set(k, new THREE.MeshStandardMaterial({ color, roughness: rugosidad, metalness: metal }));
  return cache.get(k);
}
export function malla(geo, material, { sombra = true, recibe = true, pos, rot, esc } = {}) {
  const m = new THREE.Mesh(geo, material);
  m.castShadow = sombra; m.receiveShadow = recibe;
  if (pos) m.position.set(...pos);
  if (rot) m.rotation.set(...rot);
  if (esc) m.scale.set(...esc);
  return m;
}
export function lienzo(w, h, dibujar) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  dibujar(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
/** Mantel a cuadros; `rep` = cuántas veces se repite (cada repetición mide 3 unidades). */
export function cuadros(color, repX, repZ) {
  const t = lienzo(64, 64, (g) => {
    g.fillStyle = '#fff6e4'; g.fillRect(0, 0, 64, 64);
    g.fillStyle = color; g.globalAlpha = 0.45; g.fillRect(0, 0, 32, 64); g.fillRect(0, 0, 64, 32);
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repX, repZ);
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 });
}
