// Vuelve translúcido lo que tape al jugador: rivales cercanos a la cámara y objetos grandes.
import * as THREE from 'three';

/** Prepara un objeto para poder atenuarlo sin afectar a otros (materiales propios). */
export function atenuable(objeto) {
  const materiales = [];
  objeto.traverse((o) => {
    if (!o.isMesh) return;
    const copia = (m) => { const c = m.clone(); c.userData.base = m.opacity; c.userData.transparente = m.transparent; materiales.push(c); return c; };
    o.material = Array.isArray(o.material) ? o.material.map(copia) : copia(o.material);
  });
  let alfa = 1;
  return {
    objeto, materiales,
    get alfa() { return alfa; },
    fundir(meta, dt) {
      alfa += (meta - alfa) * (1 - Math.exp(-dt * 10));
      if (Math.abs(meta - alfa) < 0.01) alfa = meta;
      const trans = alfa < 0.99;
      for (const m of materiales) {
        const t = trans || m.userData.transparente;
        if (m.transparent !== t) { m.transparent = t; m.needsUpdate = true; }
        m.opacity = m.userData.base * alfa;
      }
    },
    liberar() { for (const m of materiales) m.dispose(); },
  };
}

const rampa = (v, a, b) => Math.max(0, Math.min(1, (v - a) / (b - a)));
const ab = new THREE.Vector3(), ac = new THREE.Vector3();

/** Opacidad deseada para un rival según dónde está respecto a cámara -> jugador. */
export function alfaRival(camara, jugador, rival) {
  ab.copy(jugador).sub(camara); ab.y += 0.8;
  ac.copy(rival).sub(camara); ac.y += 0.8;
  const d = ac.length(), t = ac.dot(ab) / ab.lengthSq();
  let alfa = rampa(d, 2, 4.2); // pegado a la cámara: desaparece
  if (t > 0 && t < 0.9) { // entre la cámara y el jugador
    const lado = ac.addScaledVector(ab, -t).length();
    alfa = Math.min(alfa, 0.22 + 0.78 * rampa(lado, 1, 1.9));
  }
  return alfa;
}

/** Objetos fijos marcados con userData.tapable: se atenúan cuando cruzan la línea de visión. */
export function crearTapables(raices) {
  const lista = [], rayo = new THREE.Ray(), punto = new THREE.Vector3(), dir = new THREE.Vector3(), fin = new THREE.Vector3();
  for (const raiz of raices) {
    raiz.updateMatrixWorld(true);
    const marcados = [];
    raiz.traverse((o) => { if (o.userData.tapable) marcados.push(o); });
    for (const o of marcados) o.traverse((m) => {
      if (m.isMesh) lista.push({ caja: new THREE.Box3().setFromObject(m), a: atenuable(m) });
    });
  }
  const tapada = (e, camara, jugador) => {
    if (e.caja.distanceToPoint(camara) < 0.8) return true;
    for (const altura of [0.5, 1.4]) {
      fin.copy(jugador); fin.y += altura;
      const largo = dir.copy(fin).sub(camara).length();
      rayo.set(camara, dir.divideScalar(largo));
      if (rayo.intersectBox(e.caja, punto) && punto.distanceTo(camara) < largo - 0.7) return true;
    }
    return false;
  };
  const actualizarMulti = (vistas, dt) => {
    for (const e of lista) {
      let tapa = false;
      for (const v of vistas) if (tapada(e, v.camara, v.jugador)) { tapa = true; break; }
      e.a.fundir(tapa ? 0.2 : 1, dt);
    }
  };
  return {
    actualizar(camara, jugador, dt) { actualizarMulti([{ camara, jugador }], dt); },
    /** Varias cámaras a la vez (cuadrantes multijugador). */
    actualizarMulti,
    liberar() { for (const e of lista) e.a.liberar(); },
  };
}

/** Libera la memoria de GPU de un grupo completo. */
export function liberar(raiz) {
  raiz.traverse((o) => {
    if (o.isInstancedMesh) o.dispose();
    o.geometry?.dispose();
    for (const m of [o.material].flat()) if (m) { m.map?.dispose(); m.dispose(); }
  });
  raiz.removeFromParent();
}
