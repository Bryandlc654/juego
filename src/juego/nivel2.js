// Nivel 2 «La Hora del Baño»: datos, obstáculos y rutas de la IA (sin three).
import { montarMundo } from './mundo.js';

export const META_Z = 360;
export const ANCHO = 11.4;
export const TRAMOS = [
  { nombre: 'Salida', z: 2 },
  { nombre: 'Esponjas', z: 14 },
  { nombre: 'Barcos y bandejas', z: 80 },
  { nombre: 'Chorros de ducha', z: 154 },
  { nombre: 'Pompas de jabón', z: 213 },
  { nombre: 'Cepillos rodantes', z: 276 },
  { nombre: 'Meta', z: 342 },
];
export const REBOTE = 16.4; // sube ~4 (un salto normal sube 1.7)
export const REPISAS = [{ z0: 30.6, z1: 46, alto: 2.6 }, { z0: 46, z1: 62, alto: 5.2 }];
export const AGUAS = [{ z0: 86, z1: 149.4 }, { z0: 218, z1: 270 }];
/** Todos los valores de dificultad del nivel, juntos para retocarlos. */
export const DIFICULTAD = {
  barco: { hundir: 0.52, subir: 0.5, fondo: 1.1, largo: 3.2, vaiven: 1.7 },
  pompa: { aguanta: 0.65, vuelve: 3, radio: 1.25 },
  chorro: { ciclo: 3.0, aviso: 0.8, abierto: 1.3, fuerza: 6.5 },
  cepillos: { factor: 1.35 },
};
export const BARCO = DIFICULTAD.barco;
export const POMPA = Object.assign(DIFICULTAD.pompa, { columnas: [-4, -1.1] });
export const CHORRO = DIFICULTAD.chorro;
/** Barreras de jabón de la pasarela segura: [x, z]. */
export const BARRERAS = [[2.55, 228], [4.35, 236], [2.55, 244], [4.35, 252], [2.55, 260]];
export const CEPILLOS = [
  { tipo: 'cruza', z: 287, w: 1.7, a: 0, amp: 3.9 },
  { tipo: 'cruza', z: 294, w: 2.1, a: 2, amp: 3.9 },
  { tipo: 'cruza', z: 301, w: 1.9, a: 4.1, amp: 3.9 },
  { tipo: 'cruza', z: 308, w: 2.3, a: 1, amp: 3.9 },
  { tipo: 'gira', x: -2.4, z: 317, w: 2.1, a: 0.5 },
  { tipo: 'gira', x: 2.4, z: 326, w: -2.3, a: 2.2 },
  { tipo: 'gira', x: -1.2, z: 335, w: 2.2, a: 4 },
  // recta final: dos más, ya pasado el último punto de control
  { tipo: 'cruza', z: 346, w: 1.5, a: 1.3, amp: 3.9 },
  { tipo: 'cruza', z: 353, w: 1.8, a: 3.5, amp: 3.9 },
];

const mod = (a, n) => ((a % n) + n) % n;

function solidos() {
  const lista = [];
  const caja = (s) => { lista.push({ tipo: 'caja', ...s }); return lista.at(-1); };
  const suelo = (z0, z1, clase = 'azulejo') => caja({ clase, x: 0, y: -0.5, z: (z0 + z1) / 2, hx: ANCHO / 2, hy: 0.5, hz: (z1 - z0) / 2 });
  const esponjas = (z0, z1, base) => [-3.8, 0, 3.8].forEach((x, i) =>
    caja({ clase: 'esponja', indice: i, x, y: base, z: (z0 + z1) / 2, hx: 1.86, hy: 0.25, hz: (z1 - z0) / 2, rebote: REBOTE }));

  suelo(-5, 16, 'alfombrilla');
  suelo(16, 30.6);
  esponjas(28, 30.6, 0);
  for (const r of REPISAS) caja({ clase: 'repisa', x: 0, y: (r.alto - 1) / 2, z: (r.z0 + r.z1) / 2, hx: ANCHO / 2, hy: (r.alto + 1) / 2, hz: (r.z1 - r.z0) / 2 });
  esponjas(43.4, 46, REPISAS[0].alto);
  lista.push({ tipo: 'rampa', clase: 'tobogan', x: 0, y: 2.6, z: 70, hx: ANCHO / 2, hz: 8, y0: 5.2, y1: 0 });
  suelo(78, AGUAS[0].z0);

  // Barcos y bandejas: se hunden al pisarlos y vuelven a subir
  for (let i = 0; i < 12; i++) {
    const z = 89 + i * 5.2, bandeja = i % 3 === 1, mueve = i % 4 === 2 || i % 4 === 3;
    for (const ruta of [-1, 1]) {
      const x0 = ruta * 2.9;
      const s = caja({ clase: bandeja ? 'bandeja' : 'barco', ruta, fila: i, x: x0, y: -0.35, z, hx: bandeja ? 1.9 : 1.6, hy: 0.35, hz: BARCO.largo / 2,
        dinamico: true, hund: 0, pisado: false, xEn: () => x0 });
      if (mueve) { s.xEn = (t) => x0 + BARCO.vaiven * Math.sin(t * 1.05 + i * 1.3 + (ruta > 0 ? Math.PI : 0)); s.mover = (t) => { s.x = s.xEn(t); }; }
      s.avanzar = (dt) => {
        s.hund = s.pisado ? Math.min(BARCO.fondo, s.hund + BARCO.hundir * dt) : Math.max(0, s.hund - BARCO.subir * dt);
        const y = -0.35 - s.hund;
        s.dy = y - s.y; s.y = y; s.pisado = false;
      };
    }
  }

  suelo(AGUAS[0].z1, AGUAS[1].z0);
  // bordes parciales de la ducha: protegen solo a ratos
  for (const [z0, z1] of [[158, 170], [178, 190], [198, 208]]) {
    for (const x of [-5.5, 5.5]) caja({ clase: 'borde', x, y: 0.55, z: (z0 + z1) / 2, hx: 0.2, hy: 0.55, hz: (z1 - z0) / 2 });
  }

  // Pompas (rápidas) a la izquierda y pasarela firme con barreras (lenta) a la derecha
  for (let i = 0; i < 12; i++) {
    for (const x of POMPA.columnas) {
      const s = { tipo: 'disco', clase: 'pompa', fila: i, columna: x, x, y: -0.3, z: 220.45 + i * 4.3, r: POMPA.radio, hy: 0.3, dinamico: true, cuenta: -1, ausente: 0, pisado: false };
      s.avanzar = (dt) => {
        if (s.ausente > 0) {
          s.ausente -= dt;
          if (s.ausente <= 0) { s.ausente = 0; s.y = -0.3; s.cuenta = -1; }
        } else {
          if (s.pisado && s.cuenta < 0) s.cuenta = 0;
          if (s.cuenta >= 0 && (s.cuenta += dt) >= POMPA.aguanta) { s.ausente = POMPA.vuelve; s.y = -100; s.cuenta = -1; }
        }
        s.dy = 0; s.pisado = false;
      };
      lista.push(s);
    }
  }
  caja({ clase: 'pasarela', x: 3.45, y: -0.5, z: (AGUAS[1].z0 + AGUAS[1].z1) / 2, hx: 2.25, hy: 0.5, hz: (AGUAS[1].z1 - AGUAS[1].z0) / 2 });
  for (const [x, z] of BARRERAS) caja({ clase: 'jabon', x, y: 1, z, hx: 1.35, hy: 1, hz: 0.5 });

  suelo(AGUAS[1].z1, 378);
  for (const c of CEPILLOS) if (c.tipo === 'gira') lista.push({ tipo: 'disco', clase: 'eje', x: c.x, y: 0.5, z: c.z, r: 0.45, hy: 0.5 });
  return lista;
}

function peligros() {
  const k = DIFICULTAD.cepillos.factor;
  return CEPILLOS.map((c0) => {
    const c = { ...c0, w: c0.w * k };
    const p = { tipo: 'capsula', clase: 'cepillo', cepillo: c, x: 0, y: 0.5, z: c.z, x2: 0, z2: c.z, r: 0.45, ang: c.a };
    if (c.tipo === 'cruza') {
      let vx = 0;
      p.mover = (t) => {
        const x = c.amp * Math.sin(c.w * t + c.a);
        vx = c.amp * c.w * Math.cos(c.w * t + c.a);
        p.x = p.x2 = x; p.z = c.z - 1.3; p.z2 = c.z + 1.3; p.ang = x;
      };
      p.velEn = () => ({ vx, vz: 0 });
    } else {
      p.mover = (t) => {
        p.ang = c.a + c.w * t;
        const s = Math.sin(p.ang), k = Math.cos(p.ang);
        p.x = c.x + s * 0.7; p.z = c.z + k * 0.7; p.x2 = c.x + s * 4.2; p.z2 = c.z + k * 4.2;
      };
      p.velEn = (x, z) => ({ vx: c.w * (z - c.z), vz: -c.w * (x - c.x) });
    }
    return p;
  });
}

function chorros() {
  return [[-2.6, 163, -1], [2.6, 173.5, 1], [-0.5, 184, -1], [1.8, 193.5, 1], [-2.6, 203, -1]].map(([x, z, sentido], i) => {
    const e = { x, z, r: 2.4, vx: sentido * CHORRO.fuerza, activo: false, aviso: false, fase: i * 1.25 };
    e.mover = (t) => {
      const u = mod(t + e.fase, CHORRO.ciclo), inicio = CHORRO.ciclo - CHORRO.abierto;
      e.activo = u >= inicio;
      e.aviso = !e.activo && u >= inicio - CHORRO.aviso;
    };
    return e;
  });
}

export function crearMundo() {
  return montarMundo({
    solidos: solidos(), peligros: peligros(), empujes: chorros(),
    killY: (x, z) => (Math.abs(x) < 9 && AGUAS.some((a) => z > a.z0 && z < a.z1) ? -0.75 : -3),
    punto(c) {
      return { x: c.puesto ?? 0, y: 0, z: TRAMOS[c.tramo].z };
    },
  });
}

function objetivo(c, t, { carril, ruta }, mundo, real) {
  const limitar = (v) => Math.max(-5, Math.min(5, v));
  // barcos: siguiente de su ruta, donde estará en medio segundo
  if (c.z > AGUAS[0].z0 - 4 && c.z < AGUAS[0].z1 - 1) {
    const g = mundo.solidos.find((s) => (s.clase === 'barco' || s.clase === 'bandeja') && s.ruta === ruta && s.z > c.z + 1.8);
    return { x: g ? g.xEn(t + 0.45) : ruta * 2.9, z: g ? g.z : c.z + 5 };
  }
  if (c.z > AGUAS[1].z0 - 5 && c.z < AGUAS[1].z1 - 0.5) {
    if (ruta < 0) { // por las pompas: la siguiente que exista, en su columna si puede
      const [a, b] = POMPA.columnas;
      const mia = c.x < (a + b) / 2 ? a : b;
      const libres = real.solidos.filter((s) => s.clase === 'pompa' && s.z > c.z + 1.5 && s.z < c.z + 6 && s.y > -50);
      const g = libres.find((s) => s.columna === mia) ?? libres[0];
      return g ? { x: g.x, z: g.z } : { x: mia, z: c.z + 4.3 };
    }
    const barrera = BARRERAS.find(([, z]) => z > c.z - 0.9 && z < c.z + 8);
    if (!barrera) return { x: 3.45, z: c.z + 4.5 };
    const [bx, bz] = barrera;
    return { x: bx < 3.45 ? 4.9 : 2, z: c.z + Math.max(1.5, Math.min(4.5, bz - c.z - 0.8)) };
  }
  return { x: limitar(carril), z: c.z + 4.5 };
}

export const nivel2 = { id: 2, nombre: 'La Hora del Baño', crear: crearMundo, tramos: TRAMOS, metaZ: META_Z, objetivo };
