// Física propia: sin three ni DOM (se prueba en Node).
export const DT = 1 / 60;
export const RADIO = 0.35, ALTO = 1.6, PASO_ESCALON = 0.3, MARGEN_APOYO = 0.15;
export const VEL = 7, ACEL_SUELO = 55, ACEL_AIRE = 20;
export const ALTURA_SALTO = 1.7, G_SUBIDA = 33.6, G_BAJADA = 54;
export const V_SALTO = Math.sqrt(2 * G_SUBIDA * ALTURA_SALTO);
export const COYOTE = 0.1, BUFFER = 0.12, ATURDIDO = 0.8, INMUNE = 1.8, PENAL = 1;

const limitar = (v, a, b) => (v < a ? a : v > b ? b : v);

export function crearCuerpo(x = 0, y = 0, z = 0) {
  return { x, y, z, vx: 0, vy: 0, vz: 0, suelo: true, apoyo: -1, friccion: 1, coyote: 0, buffer: 0,
    aturdido: 0, inmune: 0, penal: 0, yaw: 0, tramo: 0, evento: null, caidas: 0, golpes: 0 };
}

// ---------- Sólidos: caja (con giro en Y), disco y rampa (sube o baja a lo largo de Z) ----------
/** Punto de la planta del sólido más cercano a (x,z); `dentro` si (x,z) cae sobre la planta. */
function cercano(s, x, z) {
  if (s.tipo === 'disco') {
    const dx = x - s.x, dz = z - s.z, d = Math.hypot(dx, dz);
    if (d <= s.r) return { x, z, dentro: true, d: 0 };
    return { x: s.x + (dx / d) * s.r, z: s.z + (dz / d) * s.r, dentro: false, d: d - s.r };
  }
  const c = s.giro ? Math.cos(s.giro) : 1, n = s.giro ? Math.sin(s.giro) : 0;
  const dx = x - s.x, dz = z - s.z;
  const lx = dx * c - dz * n, lz = dx * n + dz * c; // a coordenadas locales
  const px = limitar(lx, -s.hx, s.hx), pz = limitar(lz, -s.hz, s.hz);
  const dentro = px === lx && pz === lz;
  return { x: s.x + px * c + pz * n, z: s.z - px * n + pz * c, dentro, d: dentro ? 0 : Math.hypot(lx - px, lz - pz), lx, lz, c, n };
}
export function cima(s, z) {
  if (s.tipo === 'rampa') return s.y0 + (s.y1 - s.y0) * limitar((z - s.z + s.hz) / (2 * s.hz), 0, 1);
  return s.y + s.hy;
}
const base = (s) => (s.tipo === 'rampa' ? Math.min(s.y0, s.y1) - 1 : s.y - s.hy);
const alcance = (s) => (s.tipo === 'disco' ? s.r : s.giro ? Math.hypot(s.hx, s.hz) : s.hz);

/** Superficie más alta bajo (x,z) que no supere `tope`. */
export function sueloEn(mundo, x, z, tope = Infinity, margen = MARGEN_APOYO) {
  let mejor = -Infinity, solido = null;
  for (const s of mundo.solidos) {
    if (Math.abs(z - s.z) > alcance(s) + margen) continue;
    const q = cercano(s, x, z);
    if (q.d > margen) continue;
    const h = cima(s, q.z);
    if (h <= tope && h > mejor) { mejor = h; solido = s; }
  }
  return { y: mejor, solido };
}

function paredes(c, mundo, yPrevio) {
  for (const s of mundo.solidos) {
    if (Math.abs(c.z - s.z) > alcance(s) + RADIO) continue;
    const q = cercano(s, c.x, c.z);
    if (q.d >= RADIO) continue;
    // se puede subir si la cima queda a la altura de un escalón de donde venía
    if (cima(s, q.z) <= Math.max(c.y, yPrevio) + PASO_ESCALON || c.y + ALTO <= base(s)) continue;
    let nx, nz, empuje;
    if (!q.dentro) {
      nx = (c.x - q.x) / q.d; nz = (c.z - q.z) / q.d; empuje = RADIO - q.d;
    } else if (s.tipo === 'disco') {
      const d = Math.hypot(c.x - s.x, c.z - s.z) || 1;
      nx = (c.x - s.x) / d; nz = (c.z - s.z) / d; empuje = s.r + RADIO - d;
    } else {
      const ex = s.hx - Math.abs(q.lx), ez = s.hz - Math.abs(q.lz);
      const ax = ex < ez ? Math.sign(q.lx) || 1 : 0, az = ex < ez ? 0 : Math.sign(q.lz) || 1;
      nx = ax * q.c + az * q.n; nz = -ax * q.n + az * q.c; empuje = Math.min(ex, ez) + RADIO;
    }
    c.x += nx * empuje; c.z += nz * empuje;
    const v = c.vx * nx + c.vz * nz;
    if (v < 0) { c.vx -= v * nx; c.vz -= v * nz; }
  }
}

// ---------- Peligros: esferas y cápsulas horizontales ----------
/** Devuelve {nx,nz} si el cuerpo toca el peligro. */
export function toca(c, p) {
  let px = p.x, py = p.y, pz = p.z;
  if (p.tipo === 'capsula') {
    const dx = p.x2 - p.x, dz = p.z2 - p.z;
    const t = limitar(((c.x - p.x) * dx + (c.z - p.z) * dz) / (dx * dx + dz * dz || 1), 0, 1);
    px += dx * t; pz += dz * t;
  }
  const cy = limitar(py, c.y + RADIO, c.y + ALTO - RADIO);
  const ex = c.x - px, ey = cy - py, ez = c.z - pz, d2 = ex * ex + ey * ey + ez * ez, r = RADIO + p.r;
  if (d2 >= r * r) return null;
  const h = Math.hypot(ex, ez);
  return { nx: h > 1e-6 ? ex / h : 0, nz: h > 1e-6 ? ez / h : -1, px, pz };
}

export function golpear(c, nx, nz, vx = 0, vz = 0) {
  let x = nx * 6 + vx * 0.7, z = nz * 6 + vz * 0.7;
  const v = Math.hypot(x, z);
  if (v > 11) { x *= 11 / v; z *= 11 / v; }
  c.vx = x; c.vz = z; c.vy = 6; c.suelo = false; c.apoyo = -1; c.coyote = 0; c.buffer = 0;
  c.aturdido = ATURDIDO; c.inmune = INMUNE; c.golpes++; c.evento = 'golpe';
}

export function reaparecer(c, punto) {
  Object.assign(c, { x: punto.x, y: punto.y, z: punto.z, vx: 0, vy: 0, vz: 0, suelo: true, apoyo: -1, friccion: 1,
    coyote: 0, buffer: 0, aturdido: 0, penal: PENAL, inmune: INMUNE, yaw: 0, evento: 'caida' });
  c.caidas++;
}

/**
 * Avanza un paso. entrada = {x, z, saltar}: dirección en el mundo (módulo <= 1) y pulsación de salto.
 * mundo = {solidos, peligros, porId, killY(x,z), punto(cuerpo), empujes?}.
 * Un sólido puede ser `dinamico` (se entera de que lo pisan) o tener `rebote` (impulso vertical).
 */
export function paso(c, entrada, mundo, dt = DT) {
  c.evento = null;
  if (c.inmune > 0) c.inmune -= dt;
  if (c.penal > 0) { c.penal -= dt; return; }

  // arrastre de la plataforma sobre la que está
  if (c.suelo && c.apoyo >= 0) {
    const s = mundo.porId[c.apoyo];
    c.x += s.dx || 0; c.y += s.dy || 0; c.z += s.dz || 0;
  }

  if (entrada.saltar) c.buffer = BUFFER;
  if (c.aturdido > 0) {
    c.aturdido -= dt;
    const f = Math.max(0, 1 - 3 * dt); c.vx *= f; c.vz *= f;
  } else {
    let ix = entrada.x || 0, iz = entrada.z || 0;
    const m = Math.hypot(ix, iz);
    if (m > 1) { ix /= m; iz /= m; }
    const resbala = c.suelo && c.friccion < 1;
    const acel = !c.suelo ? ACEL_AIRE : resbala ? (m > 0.05 ? ACEL_SUELO * c.friccion : 40 * c.friccion * c.friccion * 3) : ACEL_SUELO;
    const dx = ix * VEL - c.vx, dz = iz * VEL - c.vz, d = Math.hypot(dx, dz), k = acel * dt;
    if (d <= k) { c.vx += dx; c.vz += dz; } else { c.vx += (dx / d) * k; c.vz += (dz / d) * k; }
    if (m > 0.1) c.yaw = Math.atan2(ix, iz);
    if (c.buffer > 0 && (c.suelo || c.coyote > 0)) {
      c.vy = V_SALTO; c.suelo = false; c.apoyo = -1; c.coyote = 0; c.buffer = 0; c.evento = 'salto';
    }
  }
  if (c.buffer > 0) c.buffer -= dt;

  const yPrevio = c.y, estaba = c.suelo;
  if (!c.suelo) {
    const g = c.vy > 0 ? G_SUBIDA : G_BAJADA;
    c.y += c.vy * dt - 0.5 * g * dt * dt;
    c.vy = Math.max(c.vy - g * dt, -25);
  }
  c.x += c.vx * dt; c.z += c.vz * dt;
  // corrientes que arrastran de lado sin derribar (chorros)
  if (mundo.empujes) {
    for (const e of mundo.empujes) if (e.activo && c.y < 2.5 && Math.hypot(c.x - e.x, c.z - e.z) < e.r) c.x += e.vx * dt;
  }
  paredes(c, mundo, yPrevio);

  const s = sueloEn(mundo, c.x, c.z, Math.max(yPrevio, c.y) + PASO_ESCALON);
  if (s.solido && c.vy <= 0 && c.y <= s.y + (estaba ? 0.25 : 0)) {
    if (!estaba) c.evento ??= 'aterriza';
    c.y = s.y; c.vy = 0; c.suelo = true; c.apoyo = s.solido.id; c.friccion = s.solido.friccion ?? 1; c.coyote = COYOTE;
    if (s.solido.dinamico) s.solido.pisado = true;
    if (s.solido.rebote) { c.vy = s.solido.rebote; c.suelo = false; c.apoyo = -1; c.coyote = 0; c.evento = 'rebote'; }
  } else {
    c.suelo = false; c.apoyo = -1;
    if (c.coyote > 0) c.coyote -= dt;
  }

  if (c.inmune <= 0) {
    for (const p of mundo.peligros) {
      if (p.inofensivo || Math.abs(p.z - c.z) > 8) continue;
      const q = toca(c, p);
      if (q) {
        const v = p.velEn ? p.velEn(q.px, q.pz) : p;
        golpear(c, q.nx, q.nz, v.vx || 0, v.vz || 0);
        break;
      }
    }
  }

  if (c.y < mundo.killY(c.x, c.z)) reaparecer(c, mundo.punto(c));
}

/** Separa suavemente a dos corredores que se solapan. */
export function separar(a, b) {
  const dx = b.x - a.x, dz = b.z - a.z, d2 = dx * dx + dz * dz, min = RADIO * 2;
  if (d2 >= min * min || Math.abs(a.y - b.y) > 1.2 || a.penal > 0 || b.penal > 0) return;
  const d = Math.sqrt(d2), nx = d > 1e-5 ? dx / d : 1, nz = d > 1e-5 ? dz / d : 0;
  const e = (min - d) * 0.15;
  a.x -= nx * e; a.z -= nz * e; b.x += nx * e; b.z += nz * e;
}
