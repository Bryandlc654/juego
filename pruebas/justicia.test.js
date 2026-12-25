// Las cuatro reglas de justicia: se comprueban en los dos niveles.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearCuerpo, paso, toca, DT, RADIO, PENAL, INMUNE } from '../src/juego/fisica.js';
import { NIVELES } from '../src/juego/niveles.js';
import { nivel1, NARANJAS } from '../src/juego/nivel1.js';

const nada = { x: 0, z: 0, saltar: false };
/** Alcance horizontal real de un salto, medido con la física, al caer `dh` por encima del despegue. */
function alcance(dh) {
  const suelo = { id: 0, tipo: 'caja', x: 0, y: -0.5, z: 0, hx: 50, hy: 0.5, hz: 50 };
  const m = { solidos: [suelo], porId: [suelo], peligros: [], killY: () => -9 };
  const c = crearCuerpo();
  c.vz = 7;
  paso(c, { x: 0, z: 1, saltar: true }, m);
  while (c.vy > 0 || c.y > dh) { suelo.y = -30; paso(c, { x: 0, z: 1, saltar: false }, m); }
  return c.z;
}

/** Separación horizontal entre las plantas de dos plataformas (0 si se tocan). */
function hueco(a, b) {
  if (a.tipo === 'disco' && b.tipo === 'disco') return Math.max(0, Math.hypot(a.x - b.x, a.z - b.z) - a.r - b.r);
  const ex = (o) => (o.tipo === 'disco' ? o.r : o.hx), ez = (o) => (o.tipo === 'disco' ? o.r : o.hz);
  return Math.hypot(Math.max(0, Math.abs(a.x - b.x) - ex(a) - ex(b)), Math.max(0, Math.abs(a.z - b.z) - ez(a) - ez(b)));
}

test('regla 1: ningún hueco obligatorio supera el 80 % del alcance del salto', () => {
  assert.ok(Math.abs(alcance(0) - 4) < 0.3, `alcance plano ${alcance(0)}`);
  for (const N of Object.values(NIVELES)) {
    const m = N.crear();
    const suelos = m.solidos.filter((s) => ['mantel', 'alfombrilla', 'azulejo', 'pasarela'].includes(s.clase));
    const tostadas = m.solidos.filter((s) => s.clase === 'tostada');
    const antesDe = (z) => suelos.filter((s) => s.z < z).sort((a, b) => b.z - a.z)[0];
    const despuesDe = (z) => suelos.filter((s) => s.z > z).sort((a, b) => a.z - b.z)[0];
    // cadenas de plataformas que hay que encadenar para cruzar
    const cadenas = [];
    if (tostadas.length) for (let col = -1; col <= 1; col++) {
      const fila = [...new Set(tostadas.map((s) => s.z))].map((z) => tostadas.filter((s) => s.z === z)
        .sort((a, b) => Math.abs(a.x - col * 3.75) - Math.abs(b.x - col * 3.75))[0]);
      cadenas.push([antesDe(fila[0].z), ...fila, despuesDe(fila.at(-1).z)]);
    }
    for (const clases of [['galleta'], ['barco', 'bandeja']]) {
      for (const ruta of [-1, 1]) {
        const fila = m.solidos.filter((s) => clases.includes(s.clase) && s.ruta === ruta);
        if (fila.length) cadenas.push([antesDe(fila[0].z), ...fila, despuesDe(fila.at(-1).z)]);
      }
    }
    assert.ok(cadenas.length >= 2);
    let peor = 0;
    for (let t = 0; t < 40; t += 0.05) {
      m.actualizar(t);
      for (const cadena of cadenas) for (let i = 1; i < cadena.length; i++) {
        const a = cadena[i - 1], b = cadena[i];
        // desnivel más desfavorable: se despega desde abajo y se llega arriba
        const cimaMin = (s) => (s.clase === 'tostada' && s.mover ? -0.45 : s.clase === 'barco' || s.clase === 'bandeja' ? -0.75 : s.y + s.hy);
        const cimaMax = (s) => (s.clase === 'tostada' && s.mover ? 0.45 : s.y + s.hy);
        const dh = Math.max(0, cimaMax(b) - cimaMin(a));
        const usado = hueco(a, b) / alcance(Math.min(dh, 1.6));
        peor = Math.max(peor, usado);
        assert.ok(usado <= 0.8, `nivel ${N.id}: ${a.clase} z=${a.z.toFixed(1)} -> ${b.clase} z=${b.z.toFixed(1)}: ${(usado * 100).toFixed(0)} % (t=${t.toFixed(2)})`);
      }
    }
    assert.ok(peor > 0.3, 'la prueba mide huecos de verdad');
  }
});

test('regla 2: todo golpe se ve venir al menos 0.8 s antes', () => {
  for (const N of Object.values(NIVELES)) {
    const m = N.crear();
    const estado = m.peligros.map(() => null);
    for (let t = 0; t < 60; t += DT) {
      m.actualizar(t);
      m.peligros.forEach((p, i) => {
        const presente = p.y > -50, activo = presente && !p.inofensivo;
        const a = estado[i] ?? { presente: t === 0 && presente, activo: t === 0 && activo, desde: t === 0 ? -9 : t, x: p.x, z: p.z };
        if (presente && !a.presente) a.desde = t; // acaba de aparecer
        if (activo && !a.activo) assert.ok(t - a.desde >= 0.8 - DT * 1.5, `nivel ${N.id}: ${p.clase} peligrosa a los ${(t - a.desde).toFixed(2)} s`);
        if (activo && a.activo) assert.ok(Math.hypot(p.x - a.x, p.z - a.z) < 0.4, `nivel ${N.id}: ${p.clase} salta de sitio`);
        estado[i] = { presente, activo, desde: a.desde, x: p.x, z: p.z };
      });
    }
  }
  assert.ok(NARANJAS.aviso >= 0.8);
  // las cucharas que cambian de sentido avisan 1 s antes de empezar a frenar
  const m = nivel1.crear(), inversas = m.peligros.filter((p) => p.invierte);
  assert.ok(inversas.length >= 1);
  for (const p of inversas) {
    let aviso = 0, previo = null, sentido = null, cambios = 0;
    for (let t = 0; t < 40; t += DT) {
      p.mover(t);
      const w = previo === null ? 0 : (p.ang - previo) / DT;
      previo = p.ang;
      aviso = p.aviso ? aviso + DT : aviso;
      if (Math.abs(w) < 0.2) continue;
      if (sentido !== null && Math.sign(w) !== sentido) {
        cambios++;
        assert.ok(aviso >= 0.8, `cambió de sentido con ${aviso.toFixed(2)} s de aviso`);
        aviso = 0;
      }
      sentido = Math.sign(w);
    }
    assert.ok(cambios >= 4);
  }
  // los chorros avisan antes de empujar
  const b = NIVELES[2].crear();
  for (const e of b.empujes) {
    let aviso = 0, antes = true, completo = false; // se mide desde el primer ciclo entero
    for (let t = -3.6; t < 20; t += DT) { // incluye la cuenta atrás
      e.mover(t);
      if (e.aviso) aviso += DT;
      if (!e.activo && !e.aviso) completo = true;
      if (e.activo && !antes) { if (completo) assert.ok(aviso >= 0.8 - DT * 1.5, `chorro con ${aviso.toFixed(2)} s de aviso`); aviso = 0; }
      antes = e.activo;
    }
  }
});

test('regla 3: nunca queda todo el ancho bloqueado', () => {
  for (const N of Object.values(NIVELES)) {
    const m = N.crear();
    const bloques = m.solidos.filter((s) => ['terron', 'jabon', 'eje'].includes(s.clase));
    const libre = (x, z) => !bloques.some((s) => (s.tipo === 'disco' ? Math.hypot(x - s.x, z - s.z) < s.r + RADIO
      : Math.abs(x - s.x) < s.hx + RADIO && Math.abs(z - s.z) < s.hz + RADIO));
    const c = crearCuerpo();
    for (let t = 0; t < 30; t += 0.25) {
      m.actualizar(t);
      for (let z = 0; z <= N.metaZ; z += 0.4) {
        const cerca = m.peligros.filter((p) => !p.inofensivo && p.y > -50 && Math.abs(p.z - z) < 7);
        let hay = false;
        for (let x = -5.3; x <= 5.3 && !hay; x += 0.1) {
          c.x = x; c.z = z; c.y = m.solidos.some((s) => s.clase === 'rampa' && Math.abs(z - s.z) <= s.hz) ? altura(m, z) : 0;
          hay = libre(x, z) && !cerca.some((p) => toca(c, p));
        }
        assert.ok(hay, `nivel ${N.id}: sin paso en z=${z.toFixed(1)}, t=${t}`);
      }
    }
  }
});
function altura(m, z) {
  const r = m.solidos.find((s) => s.clase === 'rampa' && Math.abs(z - s.z) <= s.hz);
  return r.y0 + (r.y1 - r.y0) * (z - r.z + r.hz) / (2 * r.hz);
}

test('regla 4: en los puntos de reaparición no se reciben golpes', () => {
  for (const N of Object.values(NIVELES)) {
    const m = N.crear();
    const puntos = [];
    for (let tramo = 0; tramo < N.tramos.length; tramo++) {
      for (const puesto of [-3.6, -1.2, 1.2, 3.6]) puntos.push({ ...m.punto({ tramo, puesto }), tramo });
    }
    for (let t = 0; t < 90; t += 0.05) {
      m.actualizar(t);
      for (const q of puntos) {
        const c = crearCuerpo(q.x, q.y, q.z);
        for (const p of m.peligros) assert.ok(p.inofensivo || !toca(c, p), `nivel ${N.id}, tramo ${q.tramo + 1}: ${p.clase} en t=${t.toFixed(2)}`);
        for (const e of m.empujes ?? []) assert.ok(Math.hypot(q.x - e.x, q.z - e.z) >= e.r, `nivel ${N.id}: chorro sobre el punto de control`);
      }
    }
  }
  assert.ok(PENAL + INMUNE >= 2.8);
});
