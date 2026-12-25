// IA: produce las mismas entradas que el jugador. Para decidir, ensaya varias acciones con la
// misma física sobre una copia del mundo (así anticipa plataformas, naranjas y cucharas).
import { paso, sueloEn } from './fisica.js';

const DT_ENSAYO = 1 / 30;
const GIROS = [0, 0.45, -0.45, 1.05, -1.05, 1.6, -1.6];
const limitar = (v, a, b) => Math.max(a, Math.min(b, v));

/** Parámetros del «jugador torpe» simulado: solo para medir la dificultad. */
export const TORPE = { retraso: 0.25, error: 0.1 };

export function crearIA(azar, habilidad, mundoEnsayo, nivel, mundoReal, torpe = null) {
  let proxima = 0, orden = { x: 0, z: 0, saltar: false }, carril = azar() * 8 - 4, ruta = azar() < 0.5 ? -1 : 1;
  let marcaZ = 0, marcaT = 0;

  function ensayar(c, t, dx, dz, saltar, conPeligros) {
    const k = { ...c }, mundo = mundoEnsayo;
    // los obstáculos con estado (quién pisa) parten de cómo están ahora en la carrera
    mundo.copiarEstado?.(mundoReal);
    const peligros = mundo.peligros;
    if (!conPeligros) mundo.peligros = [];
    let vuelo = saltar, resultado = 0, frenando = 0;
    const entrada = { x: dx, z: dz, saltar };
    for (let i = 0; i < 40; i++) {
      t += DT_ENSAYO;
      mundo.actualizar(t, DT_ENSAYO, c.z - 9, c.z + 12);
      mundo.avanzarEstado?.(DT_ENSAYO, c.z - 9, c.z + 12);
      // en un salto mantiene la dirección hasta caer; andando, suelta a los 0,35 s
      const soltar = vuelo ? k.suelo && i > 3 : i >= 11;
      if (soltar) { entrada.x = entrada.z = 0; frenando++; }
      paso(k, entrada, mundo, DT_ENSAYO);
      entrada.saltar = false;
      // tras un rebote mantiene la dirección hasta volver a caer
      if (k.evento === 'rebote') { vuelo = true; entrada.x = dx; entrada.z = dz; frenando = 0; }
      if (k.evento === 'caida') { resultado = -10000 + i * 10; break; }
      if (k.evento === 'golpe') { resultado = -500 + i * 8; break; }
      if (frenando > 7) break;
    }
    mundo.peligros = peligros;
    if (!resultado && !k.suelo && sueloEn(mundo, k.x, k.z, k.y + 0.3).y < -1) resultado = -5000;
    return { resultado, x: k.x, z: k.z, y: k.y };
  }

  return {
    habilidad,
    decidir(c, t, otros) {
      if (t < proxima || c.aturdido > 0 || c.penal > 0) { const o = { ...orden }; orden.saltar = false; return o; }
      proxima = t + (torpe ? torpe.retraso : 0.19 - 0.11 * habilidad) + azar() * 0.05;
      if (c.z > marcaZ + 2) { marcaZ = c.z; marcaT = t; }
      else if (t - marcaT > 5) { carril = azar() * 9 - 4.5; ruta = -ruta; marcaT = t; marcaZ = c.z - 1; }
      if (c.z < marcaZ - 6) marcaZ = c.z; // reapareció atrás

      const meta = nivel.objetivo(c, t, { carril, ruta, habilidad }, mundoEnsayo, mundoReal);
      // separación: no amontonarse
      for (const o of otros) {
        if (o === c) continue;
        const ex = c.x - o.x, ez = o.z - c.z;
        if (Math.abs(ex) < 1 && ez > -0.3 && ez < 2) meta.x += (ex >= 0 ? 1 : -1) * 0.6;
      }
      meta.x = limitar(meta.x, -5.1, 5.1);
      const rumbo = Math.atan2(meta.x - c.x, Math.max(1.5, meta.z - c.z));
      const fuerza = 0.84 + 0.16 * habilidad;
      const despiste = !torpe && azar() < (1 - habilidad) * 0.12;
      let mejor = null;
      const probar = (a, f, saltar) => {
        const dx = Math.sin(a) * f, dz = Math.cos(a) * f;
        // el torpe ve los obstáculos como estaban hace un instante
        const e = ensayar(c, t - (torpe?.retraso ?? 0), dx, dz, saltar, !despiste);
        let nota = e.resultado + (e.z - c.z) - 0.3 * Math.abs(e.x - meta.x) - (saltar ? 0.7 : 0);
        if (Math.abs(e.x) > 5.3) nota -= 2;
        if (!mejor || nota > mejor.nota) mejor = { nota, x: dx, z: dz, saltar };
        return e.resultado === 0 && !saltar && Math.abs(a - rumbo) < 0.01 && e.z - c.z > f * 2.2;
      };
      // si ir derecho es claramente bueno, no hace falta ensayar más
      if (!probar(rumbo, fuerza, false)) {
        const puedeSaltar = c.suelo || c.coyote > 0;
        if (puedeSaltar) probar(rumbo, fuerza, true);
        for (let i = 1; i < GIROS.length; i++) {
          const a = c.suelo ? rumbo + GIROS[i] : rumbo + GIROS[i] * 0.8;
          probar(a, fuerza, false);
          if (puedeSaltar && i < 5) probar(a, fuerza, true);
        }
        probar(rumbo, 0.35, false); // arrimarse despacio al borde antes de saltar
        probar(0, 0, false);
        probar(Math.PI, fuerza * 0.7, false);
        if (puedeSaltar) probar(0, 0, true);
      }
      orden = { x: mejor.x, z: mejor.z, saltar: mejor.saltar };
      if (torpe) { // error de puntería
        const g = (azar() * 2 - 1) * torpe.error, s = Math.sin(g), k = Math.cos(g);
        orden.x = mejor.x * k + mejor.z * s; orden.z = mejor.z * k - mejor.x * s;
      }
      const o = { ...orden }; orden.saltar = false;
      if (c.z >= nivel.metaZ) return { x: 0, z: 0, saltar: false };
      return o;
    },
  };
}
