// Carrera completa (jugador + rivales + nivel) sin gráficos.
import { DT, crearCuerpo, paso, separar } from './fisica.js';
import { NIVELES } from './niveles.js';
import { crearIA, TORPE } from './ia.js';

export const IDS = ['chispa', 'croki', 'lumo', 'tanko'];
export const NOMBRES_RIVALES = ['Miga', 'Canela', 'Pipa', 'Grumo', 'Nuez', 'Sorbo', 'Trufa'];

/** Generador con semilla (mulberry32). */
export function crearAzar(semilla) {
  let a = semilla >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Crea una carrera. Sin `jugadores` es el modo individual de siempre (tú + 7 rivales IA).
 * Con `jugadores` = [{ id, nombre, personaje }] (2 a 8) hay varios humanos; la IA completa
 * hasta 8 corredores. `paso()` acepta entonces un array de mandos (uno por humano).
 */
export function crearCarrera({ semilla = 1, personaje = 'chispa', auto = false, tramo = 1, cuenta = 0, nivel = 1, torpe = false, jugadores = null } = {}) {
  const N = NIVELES[nivel] ?? NIVELES[1], { tramos: TRAMOS, metaZ: META_Z } = N;
  const azar = crearAzar(semilla), mundo = N.crear(), ensayo = N.crear();
  const tramoNum = Number.isFinite(+tramo) ? Math.floor(+tramo) : 1;
  const inicio = Math.max(0, Math.min(TRAMOS.length - 1, tramoNum - 1));
  const puestos = [];
  for (const z of [2.6, 0]) for (const x of [-3.6, -1.2, 1.2, 3.6]) puestos.push({ x, z });
  const multi = Array.isArray(jugadores) && jugadores.length > 0;
  const humanos = multi ? jugadores.slice(0, 8) : null;
  const nHumanos = multi ? humanos.length : 1;
  // El jugador individual sale en la segunda fila (orden original). En multijugador los humanos
  // ocupan la segunda fila, simétricos desde el centro, y la IA completa el resto de puestos.
  const orden = multi ? [6, 5, 4, 7, 0, 3, 1, 2] : [5, 0, 1, 2, 3, 4, 6, 7];
  const otros = IDS.filter((i) => i !== personaje);

  const corredores = orden.map((p, i) => {
    const esHumano = i < nHumanos;
    const { x, z } = puestos[p];
    const c = crearCuerpo(x, 0, inicio ? TRAMOS[inicio].z + (z - 1) : z);
    c.puesto = x; c.tramo = inicio;
    N.salida?.(c, inicio, p > 3);
    const nombre = esHumano ? (multi ? humanos[i].nombre ?? `Jugador ${i + 1}` : 'Tú') : NOMBRES_RIVALES[i - nHumanos];
    const pers = esHumano ? (multi ? humanos[i].personaje ?? IDS[0] : personaje)
      : multi ? IDS[(i - nHumanos) % IDS.length] : [...otros, personaje][(i - 1) % 4];
    Object.assign(c, {
      jugador: esHumano,
      indiceJugador: esHumano ? i : -1,
      idJugador: multi && esHumano ? humanos[i].id ?? String(i) : null,
      personaje: pers,
      nombre,
      tiempo: null, avance: c.z,
    });
    // rivales de flojos a muy buenos (los humanos llevan 0.9 si los conduce la IA)
    const habilidad = esHumano || torpe ? 0.9 : 0.35 + 0.65 * azar();
    c.ia = !esHumano || auto ? crearIA(crearAzar(semilla * 131 + i * 977), habilidad, ensayo, N, mundo, torpe ? TORPE : null) : null;
    c.descanso = { x, z: META_Z + 4 + (i % 3) * 2.4 };
    c.anterior = { x: c.x, y: c.y, z: c.z, yaw: c.yaw };
    return c;
  });

  const quieto = { x: 0, z: 0, saltar: false };
  const carrera = {
    mundo, ensayo, corredores, t: -cuenta, nivel: N,
    jugador: corredores[0],
    jugadores: corredores.filter((c) => c.jugador),
    /** Avanza un paso fijo. `mando` = entrada (o array de entradas por humano) en coordenadas del mundo. */
    paso(mandos = quieto) {
      carrera.t += DT;
      const t = carrera.t;
      mundo.actualizar(t);
      mundo.avanzarEstado?.(DT);
      for (const c of corredores) {
        const a = c.anterior;
        a.x = c.x; a.y = c.y; a.z = c.z; a.yaw = c.yaw;
        let e = quieto;
        if (t >= 0) {
          if (c.tiempo !== null) {
            const dx = c.descanso.x - c.x, dz = c.descanso.z - c.z, d = Math.hypot(dx, dz);
            e = d > 0.6 ? { x: (dx / d) * 0.5, z: (dz / d) * 0.5, saltar: false } : quieto;
          } else if (c.ia) e = c.ia.decidir(c, t, corredores);
          else if (c.indiceJugador >= 0) e = Array.isArray(mandos) ? (mandos[c.indiceJugador] ?? quieto) : mandos;
        }
        paso(c, e, mundo);
        if (c.evento === 'caida') { a.x = c.x; a.y = c.y; a.z = c.z; a.yaw = c.yaw; }
        while (c.suelo && c.tramo < TRAMOS.length - 1 && c.z >= TRAMOS[c.tramo + 1].z) c.tramo++;
        if (c.tiempo === null) {
          c.avance = c.z;
          if (t >= 0 && c.z >= META_Z) { c.tiempo = t; c.avance = META_Z; c.evento = 'meta'; }
        }
      }
      for (let i = 0; i < corredores.length; i++)
        for (let j = i + 1; j < corredores.length; j++) separar(corredores[i], corredores[j]);
    },
    /** Pasa un corredor humano a la IA (por ejemplo, si se desconecta su móvil). */
    darControlIA(corredor, habilidad = 0.75) {
      if (!corredor || corredor.ia) return;
      corredor.ia = crearIA(crearAzar(semilla * 131 + corredor.indiceJugador * 977 + 7), habilidad, ensayo, N, mundo, null);
      corredor.abandonado = true;
    },
    /** Clasificación actual: llegados por tiempo y el resto por avance. */
    clasificacion() {
      return [...corredores].sort((a, b) => (a.tiempo ?? Infinity) - (b.tiempo ?? Infinity) || b.avance - a.avance);
    },
    terminada: () => corredores.every((c) => c.tiempo !== null),
  };
  return carrera;
}
