// Nivel 1 «El Desayuno»: datos y movimiento de obstáculos como función pura del tiempo de carrera.
import { montarMundo, giroConCambio } from './mundo.js';

/** Todos los valores de dificultad del nivel, juntos para retocarlos. */
export const DIFICULTAD = {
  tostadas: { largo: 4.0, vaiven: 0.45, ritmo: 1.8, extraMoviles: [[2, 1], [6, 1]] }, // [fila, columna]
  naranjas: { velocidad: 7.2, separacion: 20, porCarril: 3, aviso: 0.8 },
  galletas: { radio: 1.55, vaiven: 1.35, ritmo: 1.15 },
  cucharas: { factor: 1.18, invierten: [1, 3], medio: 5, vuelta: 1, aviso: 1 },
  terronesExtra: [[0, 240], [-4.4, 264], [4.4, 264], [0, 272]],
};

export const META_Z = 308;
export const ANCHO = 11.4;
export const TRAMOS = [
  { nombre: 'Salida', z: 2 },
  { nombre: 'Tostadas', z: 14 },
  { nombre: 'Naranjas rodantes', z: 68 },
  { nombre: 'Río de leche', z: 132 },
  { nombre: 'Cucharas giratorias', z: 175 },
  { nombre: 'Mantequilla', z: 227 },
  { nombre: 'Meta', z: 291 },
];
export const RAMPA = { z0: 74, z1: 114, z2: 119, z3: 129, alto: 5 };
export const RIO = { z0: 134, z1: 173.4 };
export const alturaNaranjas = (z) => {
  const { z0, z1, z2, z3, alto } = RAMPA;
  if (z <= z0 || z >= z3) return 0;
  if (z < z1) return (alto * (z - z0)) / (z1 - z0);
  if (z < z2) return alto;
  return (alto * (z3 - z)) / (z3 - z2);
};

const mod = (a, n) => ((a % n) + n) % n;

function solidos() {
  const lista = [];
  const suelo = (z0, z1, clase, extra = {}) => lista.push({ tipo: 'caja', clase, x: 0, y: -0.5, z: (z0 + z1) / 2, hx: ANCHO / 2, hy: 0.5, hz: (z1 - z0) / 2, ...extra });
  const rampa = (z0, z1, y0, y1) => lista.push({ tipo: 'rampa', clase: 'rampa', x: 0, y: (y0 + y1) / 2, z: (z0 + z1) / 2, hx: ANCHO / 2, hz: (z1 - z0) / 2, y0, y1 });

  suelo(-5, 16, 'mantel');

  const T = DIFICULTAD.tostadas, G = DIFICULTAD.galletas;
  // Tostadas: 8 filas con huecos; las filas impares (y alguna suelta) suben y bajan
  for (let i = 0; i < 8; i++) {
    const z = 19.9 + i * 6.1, cols = i === 3 ? [-3.75, 3.75] : [-3.75, 0, 3.75];
    cols.forEach((x, j) => {
      const s = { tipo: 'caja', clase: 'tostada', x, y: -0.3, z, hx: 1.75, hy: 0.3, hz: T.largo / 2 };
      if (i % 2 || T.extraMoviles.some(([f, k]) => f === i && k === j)) s.mover = (t) => { s.y = -0.3 + T.vaiven * Math.sin(t * T.ritmo + j * 2.1 + i); };
      lista.push(s);
    });
  }

  suelo(66.5, RAMPA.z0, 'mantel');
  rampa(RAMPA.z0, RAMPA.z1, 0, RAMPA.alto);
  suelo(RAMPA.z1, RAMPA.z2, 'mantel', { y: RAMPA.alto - 0.5 });
  rampa(RAMPA.z2, RAMPA.z3, RAMPA.alto, 0);
  suelo(RAMPA.z3, RIO.z0, 'mantel');

  // Río de leche: dos rutas de galletas (izquierda y derecha) y atajos centrales
  for (let i = 0; i < 8; i++) {
    const z = 136.9 + i * 4.8;
    const mueve = i % 4 === 2 || i % 4 === 3;
    for (const ruta of [-1, 1]) {
      const x0 = ruta * 2.9;
      const s = { tipo: 'disco', clase: 'galleta', ruta, fila: i, x: x0, y: -0.25, z, r: G.radio, hy: 0.25, xEn: () => x0 };
      if (mueve) s.xEn = (t) => x0 + G.vaiven * Math.sin(t * G.ritmo + i * 1.3 + (ruta > 0 ? Math.PI : 0));
      s.mover = (t) => { s.x = s.xEn(t); s.y = -0.25 + 0.06 * Math.sin(t * 2.3 + i + ruta); };
      lista.push(s);
    }
  }

  suelo(RIO.z1, 228, 'mantel');
  // ejes de las cucharas
  for (const c of CUCHARAS) lista.push({ tipo: 'disco', clase: 'eje', x: c.x, y: 0.5, z: c.z, r: 0.45, hy: 0.5 });

  suelo(228, 289, 'mantequilla', { friccion: 0.2 });
  for (const [x, z, giro = 0] of [...TERRONES, ...DIFICULTAD.terronesExtra]) lista.push({ tipo: 'caja', clase: 'terron', x, y: 0.7, z, hx: 0.8, hy: 0.7, hz: 0.8, giro });

  suelo(289, 326, 'mantel');
  return lista;
}

export const CUCHARAS = [
  { x: -2.6, z: 186, w: 1.6, a: 0 },
  { x: 2.6, z: 194.5, w: -1.7, a: 1.2 },
  { x: -2.6, z: 203, w: 1.9, a: 2.5 },
  { x: 2.6, z: 211.5, w: -1.9, a: 4 },
  { x: 0, z: 220, w: 1.5, a: 0.7 },
];
export const TERRONES = [
  [-4, 236], [-2.4, 236], [-0.8, 236],
  [4, 244], [2.4, 244], [0.8, 244],
  [-4.6, 252, 0.4], [0, 252, 0.8], [4.6, 252, 0.2],
  [-2.6, 260], [2.6, 260, 0.5],
  [-0.8, 268], [0.8, 268],
  [-4.4, 276], [-2.8, 276], [2.8, 276], [4.4, 276],
  [-1.6, 283, 0.6], [1.6, 283, 0.3],
];
export const NARANJAS = { r: 0.8, v: DIFICULTAD.naranjas.velocidad, sep: DIFICULTAD.naranjas.separacion, porCarril: DIFICULTAD.naranjas.porCarril, aviso: DIFICULTAD.naranjas.aviso, origen: 117, fin: 71, carriles: [-4.2, -1.4, 1.4, 4.2], fase: [0, 13, 29, 37] };

function peligros() {
  const lista = [];
  const N = NARANJAS;
  N.carriles.forEach((x, k) => {
    for (let j = 0; j < N.porCarril; j++) {
      const p = { tipo: 'esfera', clase: 'naranja', x, y: -100, z: N.origen, r: N.r, vx: 0, vz: -N.v, recorrido: 0 };
      p.mover = (t) => {
        // al aparecer espera en lo alto, quieta e inofensiva, para que se vea venir
        const d = mod(t * N.v + N.fase[k] + j * N.sep, N.sep * N.porCarril) - N.v * N.aviso;
        p.inofensivo = d < 0;
        p.recorrido = Math.max(0, d);
        p.z = N.origen - p.recorrido;
        p.y = p.z >= N.fin ? alturaNaranjas(p.z) + N.r * 0.95 : -100;
      };
      lista.push(p);
    }
  });
  const C = DIFICULTAD.cucharas;
  CUCHARAS.forEach((c, i) => {
    const invierte = C.invierten.includes(i), w0 = c.w * C.factor;
    const p = { tipo: 'capsula', clase: 'cuchara', x: c.x, y: 0.45, z: c.z, x2: c.x, z2: c.z, r: 0.3, ang: c.a, eje: c, invierte, aviso: false };
    let w = w0;
    p.mover = (t) => {
      if (invierte) {
        const g = giroConCambio(t, C);
        p.ang = c.a + w0 * g.angulo; w = w0 * g.velocidad; p.aviso = g.aviso;
      } else p.ang = c.a + w0 * t;
      const s = Math.sin(p.ang), k = Math.cos(p.ang);
      p.x = c.x + s * 0.6; p.z = c.z + k * 0.6; p.x2 = c.x + s * 4.4; p.z2 = c.z + k * 4.4;
    };
    p.velEn = (x, z) => ({ vx: w * (z - c.z), vz: -w * (x - c.x) });
    lista.push(p);
  });
  return lista;
}

/** Cada mundo es independiente: la IA usa uno propio para anticipar el futuro. */
export function crearMundo() {
  return montarMundo({
    solidos: solidos(), peligros: peligros(),
    killY: (x, z) => (z > RIO.z0 && z < RIO.z1 && Math.abs(x) < 9 ? -0.75 : -3),
    /** Punto de control del cuerpo (según su tramo y su puesto). */
    punto(c) {
      const i = c.tramo, x = c.puesto ?? 0;
      return { x: i === 3 ? (x < 0 ? -2.9 : 2.9) + x * 0.15 : x, y: 0, z: TRAMOS[i].z };
    },
  });
}

/** Hacia dónde quiere ir la IA en este nivel. */
function objetivo(c, t, { carril, ruta }, mundo) {
  let x = carril;
  if (c.z > RIO.z0 - 4 && c.z < RIO.z1 - 1) {
    // siguiente galleta de su ruta, donde estará en medio segundo
    const g = mundo.solidos.find((s) => s.clase === 'galleta' && s.ruta === ruta && s.z > c.z + 1.6);
    x = g ? g.xEn(t + 0.45) : ruta * 2.9;
    return { x, z: g ? g.z : c.z + 5 };
  }
  let z = c.z + 4.5;
  if (c.z > 230 && c.z < 284) {
    // busca el carril libre de terrones más cercano en la siguiente fila
    const fila = [...TERRONES, ...DIFICULTAD.terronesExtra].filter((b) => b[1] > c.z - 0.6 && b[1] < c.z + 9);
    if (fila.length) {
      const z0 = Math.min(...fila.map((b) => b[1]));
      let mejor = x, coste = Infinity;
      for (let px = -5; px <= 5; px += 0.5) {
        if (fila.some((b) => b[1] === z0 && Math.abs(px - b[0]) < 1.35)) continue;
        const k = Math.abs(px - c.x) + Math.abs(px - carril) * 0.3;
        if (k < coste) { coste = k; mejor = px; }
      }
      x = mejor; z = c.z + Math.max(2, Math.min(4.5, z0 - c.z));
    }
  }
  return { x: Math.max(-5, Math.min(5, x)), z };
}

export const nivel1 = {
  id: 1, nombre: 'El Desayuno', crear: crearMundo, tramos: TRAMOS, metaZ: META_Z, objetivo,
  /** Ajuste de los puestos al empezar en un tramo concreto (depuración). */
  salida(c, inicio, fila) {
    if (inicio === 3) Object.assign(c, { x: (c.puesto < 0 ? -2.9 : 2.9) + c.puesto * 0.15, z: TRAMOS[3].z - (fila ? 1.2 : 0) });
  },
};
