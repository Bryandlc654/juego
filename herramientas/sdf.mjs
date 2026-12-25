// Modelado por campos de distancia (SDF) + extracción de malla "surface nets".
export const len = Math.hypot;
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const elip = (x, y, z, c, r) => {
  const a = (x - c[0]) / r[0], b = (y - c[1]) / r[1], d = (z - c[2]) / r[2];
  const k0 = len(a, b, d), k1 = len(a / r[0], b / r[1], d / r[2]);
  return k1 < 1e-6 ? -Math.min(...r) : (k0 * (k0 - 1)) / k1;
};
// Cápsula con radio variable de a (ra) hasta b (rb)
export const caps = (x, y, z, a, b, ra, rb = ra) => {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2];
  const px = x - a[0], py = y - a[1], pz = z - a[2];
  const t = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz), 0, 1);
  return len(px - bx * t, py - by * t, pz - bz * t) - (ra + (rb - ra) * t);
};
export const smin = (a, b, k) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
export const smax = (a, b, k) => -smin(-a, -b, k);
// Calcomanía en relieve: piel de `base` recortada por `region`
export const calco = (base, region, alto = 0.013, fondo = 0.03) =>
  smax(smax(base - alto, region, 0.012), -(base + fondo), 0.004);

export function gradiente(f, x, y, z, e = 0.002) {
  const g = [f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)];
  const l = len(...g) || 1;
  return g.map((v) => v / l);
}

export function mallar(f, celda) {
  // 1) límites automáticos con un muestreo grueso
  const lo = [9, 9, 9], hi = [-9, -9, -9], g = 0.03;
  for (let x = -1.05; x <= 1.05; x += g) for (let y = -0.1; y <= 2.1; y += g) for (let z = -1.1; z <= 1; z += g)
    if (f(x, y, z) < g) [x, y, z].forEach((v, i) => { lo[i] = Math.min(lo[i], v); hi[i] = Math.max(hi[i], v); });
  if (lo[0] > hi[0]) throw new Error('SDF vacío');
  const o = lo.map((v) => v - g - celda * 2);
  const n = hi.map((v, i) => Math.ceil((v + g + celda * 2 - o[i]) / celda) + 1);
  const id = (i, j, k) => i + n[0] * (j + n[1] * k);
  const v = new Float32Array(n[0] * n[1] * n[2]);
  for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++)
    v[id(i, j, k)] = f(o[0] + i * celda, o[1] + j * celda, o[2] + k * celda);
  // 2) un vértice por celda atravesada
  const mapa = new Int32Array(v.length).fill(-1), pos = [], idx = [];
  const E = [];
  for (let a = 0; a < 8; a++) for (const b of [1, 2, 4]) if (!(a & b)) E.push([a, a | b]);
  for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) {
    const c = []; let m = 0;
    for (let q = 0; q < 8; q++) { c[q] = v[id(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2))]; if (c[q] < 0) m |= 1 << q; }
    if (m === 0 || m === 255) continue;
    let s = [0, 0, 0], cnt = 0;
    for (const [a, b] of E) {
      if ((c[a] < 0) === (c[b] < 0)) continue;
      const t = c[a] / (c[a] - c[b]);
      for (let d = 0; d < 3; d++) { const A = (a >> d) & 1, B = (b >> d) & 1; s[d] += A + (B - A) * t; }
      cnt++;
    }
    const p = [i, j, k].map((q, d) => o[d] + (q + s[d] / cnt) * celda);
    // ajuste fino hacia la superficie real
    const gr = gradiente(f, ...p), d = clamp(f(...p), -celda / 2, celda / 2);
    mapa[id(i, j, k)] = pos.length / 3;
    pos.push(...p.map((q, a) => q - gr[a] * d));
  }
  // 3) un quad por arista atravesada
  const paso = [1, n[0], n[0] * n[1]];
  for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++) {
    const a = id(i, j, k);
    for (let d = 0; d < 3; d++) {
      if ((v[a] < 0) === (v[a + paso[d]] < 0)) continue;
      const u = paso[(d + 1) % 3], w = paso[(d + 2) % 3];
      const q = [mapa[a], mapa[a - u], mapa[a - u - w], mapa[a - w]];
      if (v[a] >= 0) q.reverse();
      idx.push(q[0], q[1], q[2], q[0], q[2], q[3]);
    }
  }
  const nor = [];
  for (let i = 0; i < pos.length; i += 3) nor.push(...gradiente(f, pos[i], pos[i + 1], pos[i + 2]));
  return { pos, nor, idx };
}
