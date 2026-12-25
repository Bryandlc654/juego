// Código QR para enlazar el mando desde el lobby (qrcode-generator, MIT Kazuhiko Arase).
// La matriz es pura (sin DOM) para poder probarla en Node; el dibujo usa un <canvas>.
import qrcode from 'qrcode-generator';

export const TAMANO_QR = 512;

/** Matriz booleana del QR (true = módulo oscuro) para el texto dado. */
export function matrizQR(texto, correccion = 'M') {
  const qr = qrcode(0, correccion); // 0 = elige la versión mínima necesaria
  qr.addData(texto);
  qr.make();
  const n = qr.getModuleCount();
  const matriz = [];
  for (let f = 0; f < n; f++) {
    const fila = [];
    for (let c = 0; c < n; c++) fila.push(qr.isDark(f, c));
    matriz.push(fila);
  }
  return { n, matriz, version: (n - 17) / 4 };
}

/** Dibuja el QR en un canvas cuadrado, con zona blanca de silencio de 4 módulos. */
export function dibujarQR(canvas, texto, { tamano = TAMANO_QR, margen = 4, oscuro = '#2a2140', claro = '#ffffff' } = {}) {
  const { n, matriz, version } = matrizQR(texto);
  const total = n + margen * 2;
  const escala = Math.max(1, Math.floor(tamano / total));
  const lado = escala * total;
  canvas.width = lado;
  canvas.height = lado;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D no disponible');
  ctx.fillStyle = claro;
  ctx.fillRect(0, 0, lado, lado);
  ctx.fillStyle = oscuro;
  for (let f = 0; f < n; f++) {
    for (let c = 0; c < n; c++) {
      if (matriz[f][c]) ctx.fillRect((c + margen) * escala, (f + margen) * escala, escala, escala);
    }
  }
  return { n, lado, escala, version };
}
