// Armazón común de un mundo de nivel (sin three).
import { DT } from './fisica.js';

const mod = (a, n) => ((a % n) + n) % n;

/**
 * Giro que cambia de sentido cada `medio` segundos, frenando durante `vuelta` s.
 * Devuelve {angulo, velocidad (-1..1), aviso}: `aviso` empieza `aviso` s antes de frenar.
 */
export function giroConCambio(t, { medio, vuelta, aviso }) {
  const integral = (u) => {
    if (u < medio - vuelta) return { f: u, v: 1 };
    if (u < medio) { const x = u - (medio - vuelta); return { f: medio - vuelta + x - (x * x) / vuelta, v: 1 - (2 * x) / vuelta }; }
    if (u < 2 * medio - vuelta) return { f: medio - vuelta - (u - medio), v: -1 };
    const x = u - (2 * medio - vuelta);
    return { f: -x + (x * x) / vuelta, v: -1 + (2 * x) / vuelta };
  };
  const u = mod(t, 2 * medio), { f, v } = integral(u), falta = mod(medio - vuelta - u, medio);
  return { angulo: f, velocidad: v, aviso: falta > 0 && falta <= aviso };
}

export function montarMundo({ solidos, peligros, empujes = null, killY, punto }) {
  solidos.forEach((o, i) => { o.id = i; o.dx = o.dy = o.dz = 0; });
  const moviles = solidos.filter((o) => o.mover);
  const dinamicos = solidos.filter((o) => o.dinamico);
  const mundo = {
    solidos, porId: solidos, peligros, empujes, killY, punto,
    /** Movimiento que depende solo del tiempo (plataformas solo cerca de z si se indica). */
    actualizar(t, dt = DT, zMin = -Infinity, zMax = Infinity) {
      for (const o of moviles) {
        if (o.z < zMin || o.z > zMax) continue;
        o.mover(t - dt);
        const x = o.x, y = o.y;
        o.mover(t);
        o.dx = o.x - x; o.dy = o.y - y;
      }
      for (const o of peligros) o.mover(t);
      if (empujes) for (const o of empujes) o.mover(t);
    },
  };
  if (dinamicos.length) {
    /** Estado que depende de quién pisa (usa las marcas que dejó la física). */
    mundo.avanzarEstado = (dt, zMin = -Infinity, zMax = Infinity) => {
      for (const o of dinamicos) if (o.z >= zMin && o.z <= zMax) o.avanzar(dt);
    };
    mundo.copiarEstado = (origen) => {
      for (const o of dinamicos) {
        const q = origen.porId[o.id];
        o.y = q.y; o.hund = q.hund; o.cuenta = q.cuenta; o.ausente = q.ausente; o.pisado = q.pisado; o.dy = 0;
      }
    };
  }
  mundo.actualizar(0);
  return mundo;
}
