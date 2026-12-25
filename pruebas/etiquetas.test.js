import { test } from 'node:test';
import assert from 'node:assert/strict';
import { colocarEtiquetas, rectangulo, solapan } from '../src/juego/colocar-etiquetas.js';
import { crearAzar } from '../src/juego/simulacion.js';

const DT = 1 / 60;
const opciones = { dt: DT, ancho: 390, alto: 700 };
const etiqueta = (id, x, y, extra = {}) => ({ id, x, y, w: 52, h: 20, yo: false, orden: +id || 0, oculta: false, ...extra });
const visibles = (lista, salida) => lista.filter((e) => salida.get(e.id).visible)
  .map((e) => ({ id: e.id, r: rectangulo({ ...e, x: salida.get(e.id).x, y: salida.get(e.id).y }, 0) }));
function sinSolapes(lista, salida) {
  const v = visibles(lista, salida);
  for (let i = 0; i < v.length; i++) for (let j = i + 1; j < v.length; j++) assert.ok(!solapan(v[i].r, v[j].r), `se solapan ${v[i].id} y ${v[j].id}`);
}

test('ningún par de nombres visibles se solapa, en 3000 fotogramas de grupos apretados', () => {
  const azar = crearAzar(5), memoria = new Map();
  const lista = Array.from({ length: 8 }, (_, i) => etiqueta(String(i), 150 + azar() * 90, 300 + azar() * 60, { yo: i === 0 }));
  for (let f = 0; f < 3000; f++) {
    for (const e of lista) {
      e.x = Math.max(0, Math.min(390, e.x + (azar() - 0.5) * 9));
      e.y = Math.max(250, Math.min(420, e.y + (azar() - 0.5) * 9));
      if (azar() < 0.005) e.oculta = !e.oculta && !e.yo;
    }
    const s = colocarEtiquetas(lista, memoria, opciones);
    sinSolapes(lista, s);
    assert.equal(s.get('0').visible, true, '«TÚ» siempre visible');
  }
});

test('en el mismo punto: TÚ abajo, los más cercanos se apilan y el resto se oculta', () => {
  const lista = Array.from({ length: 6 }, (_, i) => etiqueta(String(i), 200, 300, { yo: i === 0 }));
  const memoria = new Map();
  let s;
  for (let f = 0; f < 60; f++) s = colocarEtiquetas(lista, memoria, opciones);
  assert.deepEqual(lista.map((e) => s.get(e.id).visible), [true, true, true, false, false, false]);
  assert.equal(s.get('0').nivel, 0);
  assert.ok(s.get('1').y < s.get('0').y && s.get('2').y < s.get('1').y);
  sinSolapes(lista, s);
});

test('sin parpadeo: una etiqueta oculta espera antes de volver', () => {
  const memoria = new Map(), yo = etiqueta('0', 200, 300, { yo: true }), otro = etiqueta('1', 200, 300);
  const paso = (oculta) => colocarEtiquetas([yo, { ...otro, oculta }], memoria, opciones).get('1').visible;
  for (let f = 0; f < 30; f++) paso(false);
  let cambios = 0, antes = paso(false);
  for (let f = 0; f < 120; f++) { // entra y sale cada fotograma
    const v = paso(f % 2 === 0);
    if (v !== antes) cambios++;
    antes = v;
  }
  assert.ok(cambios <= 1, `${cambios} cambios`);
  for (let f = 0; f < 30; f++) antes = paso(false);
  assert.equal(antes, true);
});

test('cuando vuelve a haber sitio, la etiqueta baja otra vez', () => {
  const memoria = new Map(), yo = etiqueta('0', 200, 300, { yo: true }), otro = etiqueta('1', 205, 300);
  const poner = (o) => colocarEtiquetas([yo, o], memoria, opciones).get('1');
  let r;
  for (let f = 0; f < 30; f++) r = poner(otro);
  assert.equal(r.nivel, 1);
  assert.equal(poner({ ...otro, x: 320 }).nivel, 0);
});

test('esquiva las zonas de la interfaz y no se sale de la pantalla', () => {
  const memoria = new Map(), bloqueos = [{ x0: 0, x1: 200, y0: 0, y1: 70 }];
  const lista = [etiqueta('0', -80, 900, { yo: true }), etiqueta('1', 100, 60), etiqueta('2', 2, 300)];
  let s;
  for (let f = 0; f < 30; f++) s = colocarEtiquetas(lista, memoria, { ...opciones, bloqueos });
  assert.equal(s.get('1').visible, false);
  assert.equal(s.get('2').visible, false);
  assert.ok(s.get('0').x >= 26 && s.get('0').y <= 700);
});
