import { test } from 'node:test';
import assert from 'node:assert/strict';
import jsQR from 'jsqr';
import { matrizQR } from '../src/juego/qr.js';

/** Convierte la matriz del QR en una imagen RGBA con zona de silencio, como la del canvas. */
function imagen(texto, escala = 5, margen = 4) {
  const { n, matriz } = matrizQR(texto);
  const total = (n + margen * 2) * escala;
  const data = new Uint8ClampedArray(total * total * 4).fill(255);
  for (let f = 0; f < n; f++) {
    for (let c = 0; c < n; c++) {
      if (!matriz[f][c]) continue;
      for (let dy = 0; dy < escala; dy++) {
        for (let dx = 0; dx < escala; dx++) {
          const i = (((f + margen) * escala + dy) * total + (c + margen) * escala + dx) * 4;
          data[i] = 42; data[i + 1] = 33; data[i + 2] = 64; data[i + 3] = 255;
        }
      }
    }
  }
  return { data, width: total, height: total };
}

test('el QR se decodifica exactamente al enlace del mando', () => {
  for (const texto of [
    'http://192.168.18.60:3000/mando.html?sala=patatrote',
    'http://10.0.0.7:5173/mando.html?sala=patatrote',
    'http://192.168.100.200:3001/mando.html?sala=sala-larga_123',
  ]) {
    const { data, width, height } = imagen(texto);
    const leido = jsQR(data, width, height);
    assert.ok(leido, `jsQR no pudo leer: ${texto}`);
    assert.equal(leido.data, texto);
  }
});

test('la versión crece con la longitud y la matriz es consistente', () => {
  const corto = matrizQR('http://a.b/m');
  const largo = matrizQR(`http://192.168.1.20:3000/mando.html?sala=${'x'.repeat(120)}`);
  assert.ok(corto.version >= 1 && largo.version > corto.version);
  for (const { n, matriz } of [corto, largo]) {
    assert.equal(matriz.length, n);
    assert.ok(matriz.every((fila) => fila.length === n));
    assert.equal((n - 17) % 4, 0);
    // Patrón localizador en las tres esquinas (7x7: borde oscuro, anillo claro, centro 3x3 oscuro)
    for (const [f0, c0] of [[0, 0], [0, n - 7], [n - 7, 0]]) {
      for (let f = 0; f < 7; f++) for (let c = 0; c < 7; c++) {
        const borde = f === 0 || f === 6 || c === 0 || c === 6;
        const centro = f >= 2 && f <= 4 && c >= 2 && c <= 4;
        assert.equal(matriz[f0 + f][c0 + c], borde || centro, `localizador ${f0},${c0} en ${f},${c}`);
      }
    }
  }
});
