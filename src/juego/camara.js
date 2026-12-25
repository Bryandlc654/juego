// Cámara en tercera persona: mira hacia +Z por defecto y se gira arrastrando.
import * as THREE from 'three';
import { sueloEn } from './fisica.js';

export function crearCamara() {
  const camara = new THREE.PerspectiveCamera(55, 1, 0.1, 400);
  const foco = new THREE.Vector3(), mirar = new THREE.Vector3();
  let yaw = 0, inclinacion = 0.4, sacudida = 0, lista = false, extra = 0;
  const calma = matchMedia('(prefers-reduced-motion: reduce)');
  return {
    camara,
    get yaw() { return yaw; },
    girar(dx, dy) {
      yaw -= dx * 0.006;
      inclinacion = Math.max(0.12, Math.min(1.05, inclinacion + dy * 0.004));
    },
    reiniciar() { yaw = 0; inclinacion = 0.4; lista = false; extra = 0; },
    sacudir() { if (!calma.matches) sacudida = 0.35; },
    seguir(p, dt, mundo) {
      const k = lista ? 1 - Math.exp(-dt * 9) : 1, ky = lista ? 1 - Math.exp(-dt * 5) : 1;
      lista = true;
      foco.x += (p.x - foco.x) * k; foco.z += (p.z - foco.z) * k; foco.y += (Math.max(p.y, 0) - foco.y) * ky;
      const d = camara.aspect < 1 ? 11 : 9, c = Math.cos(inclinacion);
      camara.position.set(foco.x - Math.sin(yaw) * d * c, foco.y + 1 + d * Math.sin(inclinacion), foco.z - Math.cos(yaw) * d * c);
      // si una repisa, rampa o bloque se cruza en la línea de visión, sube la cámara poco a poco
      const cabeza = Math.max(p.y, 0) + 1.3;
      let falta = 0;
      for (let f = 0.15; f <= 1.001; f += 0.085) {
        const techo = sueloEn(mundo, p.x + (camara.position.x - p.x) * f, p.z + (camara.position.z - p.z) * f, Infinity, 0.3).y + 0.5;
        if (techo > cabeza) falta = Math.max(falta, cabeza + (techo - cabeza) / f - camara.position.y);
      }
      falta = Math.min(falta, 7);
      extra = lista && extra ? extra + (falta - extra) * (1 - Math.exp(-dt * (falta > extra ? 6 : 1.8))) : falta * (1 - Math.exp(-dt * 6));
      if (extra < 0.005) extra = 0;
      camara.position.y += extra;
      mirar.set(foco.x + Math.sin(yaw) * 2.5, foco.y + 1.1, foco.z + Math.cos(yaw) * 2.5);
      if (sacudida > 0) {
        sacudida -= dt;
        camara.position.x += Math.sin(sacudida * 90) * sacudida * 0.35;
        camara.position.y += Math.cos(sacudida * 70) * sacudida * 0.25;
      }
      camara.lookAt(mirar);
    },
    /** Vista de la pantalla de título: de frente a los 4 corredores. */
    titulo(z) {
      const d = Math.max(7, 5.3 / camara.aspect);
      camara.position.set(0, 1.4 + d * 0.2, z + d);
      camara.lookAt(0, camara.aspect < 1 ? 1.2 : innerHeight < 520 ? 0.1 : 0.85, z);
      lista = false;
    },
    /** Resultados: desde el otro lado de la meta, de frente a los que ya llegaron. */
    celebrar(z) {
      const d = Math.max(13, 11 / camara.aspect);
      camara.position.set(0, 2.5 + d * 0.25, z + d);
      camara.lookAt(0, 1.6, z);
      lista = false;
    },
    ajustar(w, h) { camara.aspect = w / h; camara.fov = w < h ? 62 : 52; camara.updateProjectionMatrix(); },
  };
}
