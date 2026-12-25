// Módulo reutilizable: el visor y el juego cargan los personajes desde aquí.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';

export const PERSONAJES = [
  { id: 'chispa', nombre: 'Chispa', especie: 'Zorro', color: '#0f8f8c' },
  { id: 'croki', nombre: 'Croki', especie: 'Rana', color: '#ff8a1f' },
  { id: 'lumo', nombre: 'Lumo', especie: 'Ajolote', color: '#5fe3c0' },
  { id: 'tanko', nombre: 'Tanko', especie: 'Rinoceronte', color: '#d92f45' },
];
export const ANIMACIONES = ['reposo', 'correr', 'saltar', 'caer', 'golpe', 'victoria', 'conducir'];
const UNA_VEZ = new Set(['saltar', 'golpe']);
const loader = new GLTFLoader(), cache = new Map();

/** Cada llamada devuelve una copia independiente (sirve para varios corredores iguales). */
export async function crearPersonaje(id, { ligero = false } = {}) {
  const ruta = `${import.meta.env.BASE_URL}personajes/${ligero ? 'ligero/' : ''}${id}.glb`;
  if (!cache.has(ruta)) {
    const carga = loader.loadAsync(ruta).catch((e) => {
      if (cache.get(ruta) === carga) cache.delete(ruta);
      throw e;
    });
    cache.set(ruta, carga);
  }
  const gltf = await cache.get(ruta), objeto = clone(gltf.scene);
  objeto.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false; } });
  const mixer = new THREE.AnimationMixer(objeto);
  const acciones = Object.fromEntries(gltf.animations.map((c) => {
    const a = mixer.clipAction(c);
    if (UNA_VEZ.has(c.name)) { a.setLoop(THREE.LoopOnce); a.clampWhenFinished = true; }
    return [c.name, a];
  }));
  let actual = null;
  return {
    objeto, mixer,
    animar(nombre, mezcla = 0.18) {
      const sig = acciones[nombre];
      if (!sig || (sig === actual && !UNA_VEZ.has(nombre))) return;
      if (actual && actual !== sig) actual.fadeOut(mezcla);
      sig.reset().fadeIn(actual && actual !== sig ? mezcla : 0).play();
      actual = sig;
    },
    actualizar(dt) { mixer.update(dt); },
  };
}
