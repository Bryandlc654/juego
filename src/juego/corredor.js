// Representación visual de un corredor: modelo, animación, nombre y marca del jugador.
import * as THREE from 'three';
import { crearPersonaje } from '../personajes.js';
import { atenuable } from './transparencia.js';
import { VEL } from './fisica.js';

export async function crearCorredor(c) {
  const p = await crearPersonaje(c.personaje, { ligero: !c.jugador });
  const grupo = new THREE.Group();
  grupo.add(p.objeto);
  // materiales propios: atenuar a un rival no afecta a sus clones
  const velo = c.jugador ? null : atenuable(p.objeto);
  if (c.jugador) {
    const aro = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.58, 32), new THREE.MeshBasicMaterial({ color: '#ffd23f', transparent: true, opacity: 0.9 }));
    aro.rotation.x = -Math.PI / 2; aro.position.y = 0.04;
    grupo.add(aro);
  }
  let yaw = 0, anim = '';
  p.animar('reposo');
  p.actualizar(Math.random() * 2);
  return {
    grupo, velo,
    liberar() {
      velo?.liberar();
      grupo.traverse((o) => { if (o.isSkinnedMesh) o.skeleton.dispose(); else if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
    },
    /** alfa = fracción entre el paso anterior y el actual. */
    dibujar(alfa, dt) {
      const a = c.anterior;
      grupo.position.set(a.x + (c.x - a.x) * alfa, a.y + (c.y - a.y) * alfa, a.z + (c.z - a.z) * alfa);
      const v = Math.hypot(c.vx, c.vz);
      const meta = c.aturdido > 0 || c.penal > 0 ? yaw : v > 0.4 ? Math.atan2(c.vx, c.vz) : c.tiempo !== null ? Math.PI : yaw;
      yaw += Math.atan2(Math.sin(meta - yaw), Math.cos(meta - yaw)) * Math.min(1, dt * 14);
      p.objeto.rotation.y = yaw;
      const sig = c.aturdido > 0 ? 'golpe' : c.penal > 0 ? 'reposo'
        : !c.suelo && c.coyote <= 0 ? (c.vy > -5 && anim === 'saltar' || c.vy > 0 ? 'saltar' : 'caer')
          : v > 1.2 ? 'correr' : c.tiempo !== null ? 'victoria' : 'reposo';
      if (sig !== anim) { anim = sig; p.animar(sig, 0.12); }
      p.mixer.timeScale = anim === 'correr' ? Math.max(0.6, Math.min(1.15, v / VEL)) : 1;
      p.objeto.visible = !(c.penal > 0 && Math.floor(c.penal * 10) % 2) && !(velo && velo.alfa < 0.04); // parpadeo al reaparecer
      p.actualizar(dt);
    },
  };
}
