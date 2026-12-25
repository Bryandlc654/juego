import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formato } from '../src/juego/hud.js';

test('formato: redondea a décimas sin mostrar 60.0 en el segundo 59', () => {
  assert.equal(formato(0), '0:00.0');
  assert.equal(formato(7.34), '0:07.3');
  assert.equal(formato(59.94), '0:59.9');
  assert.equal(formato(59.96), '1:00.0');
  assert.equal(formato(60), '1:00.0');
  assert.equal(formato(74.06), '1:14.1');
});
