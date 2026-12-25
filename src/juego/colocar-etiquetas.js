// Colocación de los nombres en pantalla: función pura, sin DOM ni three.
export const SEPARACION = 3, MARGEN_VUELTA = 2, ESPERA_VUELTA = 0.3, NIVELES_APILADOS = 3;

export const solapan = (a, b, margen = 0) =>
  a.x0 < b.x1 + margen && a.x1 > b.x0 - margen && a.y0 < b.y1 + margen && a.y1 > b.y0 - margen;

/** Rectángulo de una etiqueta: (x, y) es el centro de su borde inferior; `nivel` la sube. */
export function rectangulo(e, nivel) {
  const base = e.y - nivel * (e.h + SEPARACION);
  return { x0: e.x - e.w / 2, x1: e.x + e.w / 2, y0: base - e.h, y1: base };
}

/**
 * lista: [{id, x, y, w, h, yo, orden, oculta}] (orden = distancia al jugador).
 * memoria: Map que se conserva entre fotogramas (histéresis).
 * Devuelve Map id -> {visible, x, y, nivel}; las visibles nunca se solapan entre sí.
 */
export function colocarEtiquetas(lista, memoria, { dt, ancho, alto, bloqueos = [] }) {
  const salida = new Map(), puestos = [];
  const orden = [...lista].sort((a, b) => (b.yo ? 1 : 0) - (a.yo ? 1 : 0) || a.orden - b.orden || (a.id < b.id ? -1 : 1));
  for (const original of orden) {
    const m = memoria.get(original.id) ?? { visible: false, nivel: 0, espera: ESPERA_VUELTA };
    memoria.set(original.id, m);
    let e = original;
    if (e.yo) e = { ...e, x: Math.max(e.w / 2, Math.min(ancho - e.w / 2, e.x)), y: Math.max(e.h, Math.min(alto, e.y)) };
    const margen = m.visible ? 0 : MARGEN_VUELTA;
    let nivel = -1;
    if (!e.oculta) {
      // baja si hay sitio de sobra; si no, se queda donde estaba para no saltar de un sitio a otro
      const todos = Array.from({ length: NIVELES_APILADOS }, (_, i) => i);
      const opciones = [
        ...todos.filter((i) => i < m.nivel).map((i) => [i, MARGEN_VUELTA]),
        [m.nivel, margen], ...todos.filter((i) => i !== m.nivel).map((i) => [i, margen]),
      ];
      for (const [n, holgura] of opciones) {
        const r = rectangulo(e, n);
        if (!e.yo && (r.x0 < 0 || r.x1 > ancho || r.y0 < 0 || r.y1 > alto)) continue;
        if (puestos.some((p) => solapan(r, p, holgura)) || bloqueos.some((p) => solapan(r, p, holgura))) continue;
        nivel = n;
        break;
      }
      if (nivel < 0 && e.yo) nivel = 0; // «TÚ» se ve siempre
    }
    let visible = nivel >= 0;
    if (visible && !m.visible && !e.yo) {
      m.espera += dt;
      visible = m.espera >= ESPERA_VUELTA;
    } else if (!visible) m.espera = 0;
    m.visible = visible;
    if (visible) { m.nivel = nivel; puestos.push(rectangulo(e, nivel)); }
    salida.set(e.id, { visible, x: e.x, y: e.y - m.nivel * (e.h + SEPARACION), nivel: m.nivel });
  }
  return salida;
}
