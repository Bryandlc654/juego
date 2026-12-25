// Genera public/personajes/*.glb            ->   npm run personajes
// Genera public/personajes/ligero/*.glb     ->   npm run personajes:ligero   (~10 mil triángulos, para rivales)
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { writeFileSync, mkdirSync } from 'node:fs';
import { elip, caps, smin, smax, calco, mallar, gradiente, len } from './sdf.mjs';
import { crearClips } from './animaciones.mjs';

globalThis.FileReader ??= class {
  readAsArrayBuffer(b) { b.arrayBuffer().then((r) => { this.result = r; this.onloadend?.(); }); }
};

// ---------- Esqueleto común: +Z es el frente, pies en y=0 ----------
const HUESOS = {
  cadera: [null, [0, 0.4, 0]], torso: ['cadera', [0, 0.52, 0]], cabeza: ['torso', [0, 0.8, 0]],
  brazoL: ['torso', [0.2, 0.69, 0]], antebrazoL: ['brazoL', [0.35, 0.55, 0]],
  brazoR: ['torso', [-0.2, 0.69, 0]], antebrazoR: ['brazoR', [-0.35, 0.55, 0]],
  piernaL: ['cadera', [0.125, 0.37, 0]], pieL: ['piernaL', [0.135, 0.2, 0]],
  piernaR: ['cadera', [-0.125, 0.37, 0]], pieR: ['piernaR', [-0.135, 0.2, 0]],
  orejaL: ['cabeza', [0.25, 1.32, 0]], orejaR: ['cabeza', [-0.25, 1.32, 0]],
  ojoL: ['cabeza', [0.17, 1.12, 0.3]], ojoR: ['cabeza', [-0.17, 1.12, 0.3]],
  cola1: ['cadera', [0, 0.42, -0.2]], cola2: ['cola1', [0, 0.54, -0.44]],
  bufanda: ['torso', [0.1, 0.78, -0.22]],
};
const NOMBRES = Object.keys(HUESOS);

const lado = (n) => (x) => n + (x >= 0 ? 'L' : 'R');
const mezcla = (lista, k = 0.025) => (x, y, z) => {
  const d = lista.map(([h, f]) => [typeof h === 'function' ? h(x) : h, f(x, y, z)]);
  const m = Math.min(...d.map((q) => q[1])), r = {};
  for (const [h, v] of d) r[h] = (r[h] || 0) + Math.exp(-(v - m) / k);
  return r;
};
const espejo = (f) => (x, y, z) => f(Math.abs(x), y, z);

const LIGERO = process.argv.includes('--ligero');
const DETALLE = LIGERO ? 2.6 : 1.4; // más alto = menos polígonos

// En la versión ligera las primitivas de three usan menos segmentos.
const menos = (n, min) => (LIGERO ? Math.max(min, Math.round(n * 0.55)) : n);
const Esfera = (r, a, b) => new THREE.SphereGeometry(r, menos(a, 7), menos(b, 5));
const Toro = (r, t, a, b, arco) => new THREE.TorusGeometry(r, t, menos(a, 5), menos(b, 16), arco);
const Tubo = (c, a, r, b) => new THREE.TubeGeometry(c, menos(a, 10), r, menos(b, 4));
const Capsula = (r, l, a, b) => new THREE.CapsuleGeometry(r, l, menos(a, 4), menos(b, 10));

class Constructor {
  constructor() { this.solidos = []; this.b = { mate: this.nuevo(), brillo: this.nuevo() }; }
  nuevo() { return { pos: [], nor: [], col: [], si: [], sw: [], idx: [] }; }
  agregar(mat, malla, color, pesos) {
    const B = this.b[mat], base = B.pos.length / 3, c = new THREE.Color(color);
    for (let i = 0; i < malla.pos.length; i += 3) {
      const p = malla.pos.slice(i, i + 3);
      B.pos.push(...p); B.nor.push(...malla.nor.slice(i, i + 3)); B.col.push(c.r, c.g, c.b);
      const h = typeof pesos === 'function' ? pesos(...p) : pesos, w = typeof h === 'string' ? { [h]: 1 } : h;
      const o = Object.entries(w).sort((a, b) => b[1] - a[1]).slice(0, 4);
      const s = o.reduce((a, q) => a + q[1], 0);
      for (let j = 0; j < 4; j++) { B.si.push(o[j] ? NOMBRES.indexOf(o[j][0]) : 0); B.sw.push(o[j] ? o[j][1] / s : 0); }
    }
    for (const i of malla.idx) B.idx.push(base + i);
  }
  sdf(f, color, pesos, celda = 0.022, mat = 'mate') {
    this.solidos.push(f); this.agregar(mat, mallar(f, celda < 0.0165 && !LIGERO ? celda : celda * DETALLE), color, pesos);
  }
  // elimina triángulos enterrados dentro del cuerpo: no se ven y pesan
  podar() {
    for (const B of Object.values(this.b)) {
      const oculto = [], mapa = new Map(), N = { ...this.nuevo() };
      for (let i = 0; i < B.pos.length; i += 3) oculto.push(this.solidos.some((f) => f(B.pos[i], B.pos[i + 1], B.pos[i + 2]) < -0.022));
      for (let i = 0; i < B.idx.length; i += 3) {
        const t = B.idx.slice(i, i + 3);
        if (t.every((v) => oculto[v])) continue;
        for (const v of t) {
          if (!mapa.has(v)) {
            mapa.set(v, mapa.size);
            for (const [k, n] of [['pos', 3], ['nor', 3], ['col', 3], ['si', 4], ['sw', 4]]) for (let j = 0; j < n; j++) N[k].push(B[k][v * n + j]);
          }
          N.idx.push(mapa.get(v));
        }
      }
      Object.assign(B, N);
    }
  }
  geo(g, color, pesos, mat = 'mate') {
    this.agregar(mat, { pos: [...g.attributes.position.array], nor: [...g.attributes.normal.array], idx: [...g.index.array] }, color, pesos);
  }
}

// z de la superficie frontal en (x,y)
function frente(f, x, y) {
  let z = 0.9;
  for (let i = 0; i < 300; i++) { const d = f(x, y, z); if (d < 0.0005) break; z -= Math.max(d * 0.6, 0.0005); }
  return z;
}
function ojo(C, cab, x, y, e, iris, hueso, zf) {
  const z = zf ?? frente(cab, x, y), n = new THREE.Vector3(...gradiente(cab, x, y, z));
  n.y *= 0.4; n.x *= 0.6; n.normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
  const capa = (r, off, col, dx = 0, dy = 0) => {
    const g = Esfera(1, 16, 10).scale(...r.map((v) => v * e)).translate(dx * e, dy * e, off * e);
    g.applyQuaternion(q).translate(x, y, z); C.geo(g, col, hueso, 'brillo');
  };
  const m = x > 0 ? -1 : 1; // las pupilas miran un poco hacia adentro
  capa([0.083, 0.1, 0.035], 0, '#ffffff');
  capa([0.058, 0.074, 0.02], 0.027, iris, m * 0.012);
  capa([0.038, 0.052, 0.01], 0.041, '#1b1730', m * 0.012);
  capa([0.017, 0.019, 0.008], 0.049, '#ffffff', m * 0.012 + 0.017, 0.026);
  return [x, y, z];
}
function sonrisa(C, cab, ancho, y, curva, r = 0.011) {
  const pts = [];
  for (let i = 0; i <= 12; i++) {
    const t = i / 6 - 1, yy = y + curva * t * t;
    pts.push(new THREE.Vector3(t * ancho, yy, frente(cab, t * ancho, yy)));
  }
  C.geo(Tubo(new THREE.CatmullRomCurve3(pts), 24, r, 7), '#3a2036', 'cabeza');
  for (const p of [pts[0], pts[12]]) C.geo(Esfera(r * 1.5, 10, 8).translate(p.x, p.y, p.z), '#3a2036', 'cabeza');
}
const TRAZOS = { // dorsales con segmentos en una caja de 1x1
  7: [[-1, 1, 1, 1], [1, 1, -0.3, -1]],
  4: [[0.5, -1, 0.5, 1], [0.5, 1, -1, -0.25], [-1, -0.25, 1, -0.25]],
  2: [[-0.9, 0.8, 0, 1], [0, 1, 0.9, 0.5], [0.9, 0.5, -0.9, -1], [-0.9, -1, 1, -1]],
  9: [[0.8, 0.9, -0.8, 0.9], [-0.8, 0.9, -0.8, 0], [-0.8, 0, 0.8, 0], [0.8, 0.9, 0.8, -1]],
};

// ---------- Cuerpo compartido: traje, guantes, zapatillas ----------
function cuerpo(C, P) {
  const g = P.grosor ?? 1;
  const barriga = (x, y, z) => smin(elip(x, y, z, [0, 0.52, 0], [0.25 * g, 0.23, 0.22 * g]), elip(x, y, z, [0, 0.67, 0], [0.2 * g, 0.18, 0.175 * g]), 0.1);
  const brazo = espejo((x, y, z) => caps(x, y, z, [0.17, 0.71, 0], [0.35, 0.55, 0], 0.085, 0.077));
  const ante = espejo((x, y, z) => caps(x, y, z, [0.35, 0.55, 0], [0.47, 0.435, 0], 0.077, 0.07));
  const muslo = espejo((x, y, z) => caps(x, y, z, [0.125, 0.38, 0], [0.135, 0.2, 0], 0.115, 0.098));
  const canilla = espejo((x, y, z) => caps(x, y, z, [0.135, 0.2, 0], [0.14, 0.11, 0], 0.098, 0.092));
  const traje = (x, y, z) => {
    let d = smin(barriga(x, y, z), smin(brazo(x, y, z), ante(x, y, z), 0.03), 0.07);
    return smin(d, smin(muslo(x, y, z), canilla(x, y, z), 0.03), 0.05);
  };
  const w = mezcla([
    ['cadera', (x, y, z) => Math.max(barriga(x, y, z), 0) + Math.max(y - 0.46, 0) * 0.5],
    ['torso', (x, y, z) => Math.max(barriga(x, y, z), 0) + Math.max(0.46 - y, 0) * 0.5],
    [lado('brazo'), brazo], [lado('antebrazo'), ante], [lado('pierna'), muslo], [lado('pie'), canilla]]);
  C.sdf(traje, P.traje, w, 0.02);
  // disco y dorsal
  C.sdf((x, y, z) => calco(traje(x, y, z), Math.max(len(x, y - 0.555) - 0.118, 0.05 - z), 0.013), '#fffdf5', w, 0.012);
  const seg = TRAZOS[P.numero].map((s) => s.map((v, i) => v * (i % 2 ? 0.06 : 0.04) + (i % 2 ? 0.555 : 0)));
  C.sdf((x, y, z) => calco(traje(x, y, z), Math.max(Math.min(...seg.map((s) => caps(x, y, 0, [s[0], s[1], 0], [s[2], s[3], 0], 0.0155))), 0.05 - z), 0.02), '#2a2140', w, 0.008);
  C.geo(Toro(0.165 * g, 0.045, 8, 24).rotateX(Math.PI / 2).translate(0, 0.785, 0), P.acento, 'torso');
  // guantes
  C.sdf(espejo((x, y, z) => smin(elip(x, y, z, [0.55, 0.36, 0.01], [0.098, 0.102, 0.088]), caps(x, y, z, [0.52, 0.38, 0.06], [0.535, 0.4, 0.125], 0.042, 0.036), 0.03)), P.guante, lado('antebrazo'), 0.019);
  C.sdf(espejo((x, y, z) => { // puño
    const t = ((x - 0.47) * 0.72 - (y - 0.435) * 0.69), r = Math.sqrt(Math.max(0, (x - 0.47) ** 2 + (y - 0.435) ** 2 - t * t) + z * z);
    return smax(r - 0.09, Math.abs(t) - 0.028, 0.025);
  }), P.acento, lado('antebrazo'), 0.016);
  // zapatillas
  const zap = espejo((x, y, z) => smin(elip(x, y, z, [0.145, 0.075, 0.095], [0.112, 0.085, 0.13]), elip(x, y, z, [0.14, 0.095, -0.01], [0.105, 0.1, 0.115]), 0.05));
  C.sdf((x, y, z) => smax(zap(x, y, z), 0.03 - y, 0.01), P.zapato, lado('pie'), 0.018);
  C.sdf((x, y, z) => smax(zap(x, y, z) - 0.013, Math.abs(y - 0.026) - 0.026, 0.015), '#fffdf5', lado('pie'), 0.015);
}

const PERSONAJES = {
  chispa: {
    traje: '#0f8f8c', acento: '#ffc93c', guante: '#fffdf5', zapato: '#ffc93c', numero: 7,
    huesos: { orejaL: [0.22, 1.36, 0], orejaR: [-0.22, 1.36, 0] },
    construir(C) { // zorro con antiparras
      const piel = '#f2672e', crema = '#fff0d9', osc = '#4a2433';
      const craneo = espejo((x, y, z) => smin(elip(x, y, z, [0, 1.12, 0], [0.37, 0.33, 0.33]), caps(x, y, z, [0.22, 1.02, 0.05], [0.37, 0.97, 0.0], 0.15, 0.035), 0.1));
      const oreja = espejo((x, y, z) => caps(x, y, z * 1.55, [0.2, 1.34, -0.03], [0.32, 1.68, -0.03], 0.135, 0.03));
      const cab = (x, y, z) => smin(craneo(x, y, z), oreja(x, y, z), 0.05);
      const w = mezcla([['cabeza', craneo], [lado('oreja'), oreja]]);
      C.sdf(cab, piel, w);
      C.sdf(espejo((x, y, z) => calco(cab(x, y, z), Math.max(caps(x, y, 0, [0.22, 1.4, 0], [0.295, 1.58, 0], 0.062, 0.016), -z - 0.03))), osc, w, 0.012);
      C.sdf(espejo((x, y, z) => calco(cab(x, y, z), elip(x, y, z, [0.23, 0.93, 0.2], [0.2, 0.15, 0.3]))), crema, w, 0.015);
      const hoc = (x, y, z) => smin(elip(x, y, z, [0, 1.0, 0.27], [0.155, 0.105, 0.14]), elip(x, y, z, [0, 1.025, 0.39], [0.075, 0.06, 0.08]), 0.08);
      C.sdf(hoc, crema, 'cabeza', 0.017);
      C.geo(Esfera(1, 18, 12).scale(0.046, 0.034, 0.034).translate(0, 1.06, 0.46), '#2a1a2e', 'cabeza', 'brillo');
      sonrisa(C, hoc, 0.085, 0.965, 0.022, 0.009);
      antiparras(C, craneo, '#4a2433', '#ffc93c', '#56d6ff');
      cola(C, [[0, 0.42, -0.17], [0, 0.5, -0.42], [0, 0.78, -0.56]], [0.06, 0.15, 0.045], piel, crema);
      return { cab: craneo, x: 0.165, y: 1.14, e: 0.95, iris: '#2c9c6a' };
    },
  },
  croki: {
    traje: '#ff8a1f', acento: '#5b2bd6', guante: '#5b2bd6', zapato: '#5b2bd6', numero: 4, grosor: 1.06,
    construir(C) { // rana con audífonos
      const piel = '#58c13b', claro = '#e6f7a6';
      const cab = espejo((x, y, z) => smin(elip(x, y, z, [0, 1.06, 0], [0.43, 0.29, 0.34]), elip(x, y, z, [0.21, 1.33, 0.08], [0.155, 0.15, 0.145]), 0.07));
      C.sdf(cab, piel, 'cabeza');
      C.sdf((x, y, z) => calco(cab(x, y, z), Math.max(y - 0.985 - 0.5 * x * x, 0.02 - z)), claro, 'cabeza', 0.015);
      C.sdf(espejo((x, y, z) => calco(cab(x, y, z), Math.max(len((x - 0.33) * 0.9, y - 1.07) - 0.045, -z), 0.013)), '#ff9d7a', 'cabeza', 0.011);
      sonrisa(C, (x, y, z) => cab(x, y, z) - 0.006, 0.25, 0.985, 0.055, 0.012);
      for (const s of [-1, 1]) C.geo(Esfera(0.012, 8, 6).translate(s * 0.035, 1.12, frente(cab, s * 0.035, 1.12)), '#24591c', 'cabeza');
      C.geo(Toro(0.455, 0.028, 10, 48, Math.PI).scale(1, 1.02, 1.5).translate(0, 1.06, -0.12), '#5b2bd6', 'cabeza', 'brillo');
      for (const s of [-1, 1]) {
        C.geo(Capsula(0.1, 0.05, 8, 24).rotateZ(Math.PI / 2).translate(s * 0.44, 1.06, -0.1), '#5b2bd6', 'cabeza', 'brillo');
        C.geo(Esfera(1, 20, 12).scale(0.02, 0.062, 0.062).translate(s * 0.562, 1.06, -0.1), '#ffd23f', 'cabeza', 'brillo');
      }
      return { cab, x: 0.21, y: 1.345, e: 1.08, iris: '#f2a81d' };
    },
  },
  lumo: {
    traje: '#27336f', acento: '#5fe3c0', guante: '#5fe3c0', zapato: '#ff7a6b', numero: 2, grosor: 0.95,
    huesos: { orejaL: [0.34, 1.12, -0.06], orejaR: [-0.34, 1.12, -0.06] },
    construir(C) { // ajolote con bufanda
      const piel = '#a99af0', coral = '#ff7a6b';
      const cab = (x, y, z) => smin(elip(x, y, z, [0, 1.12, 0], [0.41, 0.33, 0.33]), elip(x, y, z, [0, 1.02, 0.1], [0.36, 0.2, 0.27]), 0.1);
      C.sdf(cab, piel, 'cabeza');
      const br = [[[0.3, 1.28], [0.5, 1.56]], [[0.36, 1.14], [0.67, 1.27]], [[0.35, 1.0], [0.6, 0.97]]];
      const w = mezcla([['cabeza', (x, y) => Math.max(Math.abs(x) - 0.37, 0)], [lado('oreja'), (x) => Math.max(0.45 - Math.abs(x), 0)]], 0.03);
      C.sdf(espejo((x, y, z) => Math.min(...br.map(([a, b]) => caps(x, y, z, [...a, -0.06], [...b, -0.12], 0.04, 0.062)))), coral, w, 0.017);
      C.sdf(espejo((x, y, z) => calco(cab(x, y, z), Math.max(len((x - 0.27) * 0.8, y - 1.0) - 0.04, -z), 0.013)), '#ff9fa8', 'cabeza', 0.011);
      sonrisa(C, cab, 0.13, 1.005, 0.035);
      // bufanda
      C.geo(Toro(0.2, 0.066, 14, 36).scale(1, 1, 0.85).rotateX(Math.PI / 2).translate(0, 0.795, 0), coral, 'torso');
      C.sdf((x, y, z) => { const t = -z - 0.22; return smax(elip(x, y, z, [0.1, 0.76, -0.4], [0.085, 0.034, 0.24]), t - 0.36, 0.01); }, coral, 'bufanda', 0.016);
      // cola con aleta
      const col = (x, y, z) => smin(caps(x, y, z, [0, 0.42, -0.15], [0, 0.44, -0.6], 0.085, 0.03), elip(x, y, z, [0, 0.46, -0.48], [0.032, 0.17, 0.22]), 0.05);
      C.sdf(col, piel, pesoCola, 0.019);
      return { cab, x: 0.2, y: 1.12, e: 0.95, iris: '#1f9fb8' };
    },
  },
  tanko: {
    traje: '#d92f45', acento: '#fffdf5', guante: '#2a2f45', zapato: '#2a2f45', numero: 9, grosor: 1.22,
    huesos: { orejaL: [0.27, 1.38, -0.05], orejaR: [-0.27, 1.38, -0.05] },
    construir(C) { // rinoceronte con casco
      const piel = '#6f9bc4', claro = '#a9cbe4', marfil = '#fff0d0';
      const craneo = (x, y, z) => elip(x, y, z, [0, 1.12, -0.02], [0.37, 0.34, 0.34]);
      const hoc = (x, y, z) => elip(x, y, z, [0, 0.98, 0.24], [0.25, 0.165, 0.22]);
      const cab = (x, y, z) => smin(craneo(x, y, z), hoc(x, y, z), 0.09);
      C.sdf(cab, piel, 'cabeza');
      C.sdf((x, y, z) => calco(cab(x, y, z), Math.max(y - 0.965, 0.13 - z)), claro, 'cabeza', 0.015);
      for (const s of [-1, 1]) C.geo(Esfera(1, 12, 8).scale(0.02, 0.014, 0.012).translate(s * 0.13, 1.03, frente(cab, s * 0.13, 1.03)), '#35506e', 'cabeza');
      sonrisa(C, (x, y, z) => cab(x, y, z) - 0.006, 0.14, 0.925, 0.03);
      C.sdf((x, y, z) => { const a = (y - 1.06) / 0.27; return caps(x, y, z, [0, 1.07, 0.4], [0, 1.33, 0.5 - 0.02 * a], 0.085, 0.012); }, marfil, 'cabeza', 0.016);
      const casco = (x, y, z) => smax(craneo(x, y, z) - 0.045, 1.245 + z * 0.12 - y + (z < 0 ? z * 0.75 : 0), 0.025);
      C.sdf(casco, '#d92f45', 'cabeza', 0.02, 'brillo');
      const ore = espejo((x, y, z) => caps(x, y, z * 1.3, [0.27, 1.36, -0.06], [0.37, 1.55, -0.06], 0.075, 0.042));
      C.sdf(ore, piel, lado('oreja'), 0.017);
      C.sdf(espejo((x, y, z) => calco(ore(x, y, z), Math.max(caps(x, y, 0, [0.3, 1.43, 0], [0.355, 1.53, 0], 0.036, 0.022), -z - 0.045), 0.013)), claro, lado('oreja'), 0.011);
      cola(C, [[0, 0.42, -0.2], [0, 0.42, -0.34], [0, 0.36, -0.42]], [0.04, 0.03, 0.05], piel, null);
      return { cab, x: 0.185, y: 1.14, e: 0.82, iris: '#8a4b22' };
    },
  },
};

const pesoCola = (x, y, z) => { const t = THREE.MathUtils.smoothstep(-z, 0.34, 0.52); return { cola1: 1 - t, cola2: t }; };
function cola(C, p, r, color, punta) {
  const f = (x, y, z) => smin(caps(x, y, z, p[0], p[1], r[0], r[1]), caps(x, y, z, p[1], p[2], r[1], r[2]), 0.05);
  C.sdf(f, color, pesoCola, 0.02);
  if (punta) C.sdf((x, y, z) => calco(f(x, y, z), 0.655 - y + 0.018 * Math.sin(Math.atan2(x, z + 0.5) * 6)), punta, pesoCola, 0.014);
}
function antiparras(C, cab, correa, marco, lente) {
  C.sdf((x, y, z) => calco(cab(x, y, z), Math.abs(y - 1.275 - z * 0.06) - 0.032, 0.016), correa, 'cabeza', 0.015);
  for (const s of [-1, 1]) {
    const x = s * 0.105, y = 1.305, z = frente(cab, x, y), n = new THREE.Vector3(...gradiente(cab, x, y, z));
    n.x *= 0.5; n.normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
    const pon = (g, c) => C.geo(g.applyQuaternion(q).translate(x, y, z), c, 'cabeza', 'brillo');
    pon(Toro(0.083, 0.024, 12, 32).translate(0, 0, 0.025), marco);
    pon(Esfera(1, 24, 14).scale(0.08, 0.08, 0.04).translate(0, 0, 0.018), lente);
  }
}

// ---------- Montaje y exportación ----------
for (const [id, P] of Object.entries(PERSONAJES)) {
  const C = new Constructor();
  cuerpo(C, P);
  const o = P.construir(C);
  const pos = Object.fromEntries(NOMBRES.map((n) => [n, P.huesos?.[n] ?? HUESOS[n][1]]));
  pos.ojoL = ojo(C, o.cab, o.x, o.y, o.e, o.iris, 'ojoL');
  pos.ojoR = ojo(C, o.cab, -o.x, o.y, o.e, o.iris, 'ojoR');

  C.podar();

  const huesos = {};
  for (const n of NOMBRES) {
    const b = (huesos[n] = new THREE.Bone()), padre = HUESOS[n][0]; b.name = n;
    b.position.fromArray(pos[n]);
    if (padre) { b.position.sub(new THREE.Vector3(...pos[padre])); huesos[padre].add(b); }
  }
  const raiz = new THREE.Group(); raiz.name = id; raiz.add(huesos.cadera); raiz.updateMatrixWorld(true);
  const esq = new THREE.Skeleton(NOMBRES.map((n) => huesos[n]));
  let tris = 0;
  for (const [m, B] of Object.entries(C.b)) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(B.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(B.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(B.col, 3));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(B.si, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(B.sw, 4));
    g.setIndex(B.idx); tris += B.idx.length / 3;
    const mat = new THREE.MeshStandardMaterial({ name: m, vertexColors: true, roughness: m === 'mate' ? 0.62 : 0.16, metalness: 0 });
    const s = new THREE.SkinnedMesh(g, mat); s.name = `${id}_${m}`; raiz.add(s); s.bind(esq, new THREE.Matrix4());
  }
  const glb = await new GLTFExporter().parseAsync(raiz, { binary: true, animations: crearClips(huesos), onlyVisible: false });
  mkdirSync(new URL(LIGERO ? '../public/personajes/ligero/' : '../public/personajes/', import.meta.url), { recursive: true });
  writeFileSync(new URL(`../public/personajes/${LIGERO ? 'ligero/' : ''}${id}.glb`, import.meta.url), Buffer.from(glb));
  console.log(id, `${tris} triángulos`, `${(glb.byteLength / 1024).toFixed(0)} KB`);
}
