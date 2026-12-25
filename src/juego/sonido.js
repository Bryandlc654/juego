// Efectos sintetizados con WebAudio.
let ctx = null, mudo = false;
try { mudo = localStorage.getItem('patatrote.mudo') === '1'; } catch { /* sin almacenamiento */ }

export const silenciado = () => mudo;
export function silenciar(v = !mudo) {
  mudo = v;
  try { localStorage.setItem('patatrote.mudo', v ? '1' : '0'); } catch { /* sin almacenamiento */ }
  return mudo;
}
/** El navegador solo deja sonar tras un gesto del usuario. */
export function activar() {
  try { ctx ??= new AudioContext(); if (ctx.state === 'suspended') ctx.resume(); } catch { ctx = null; }
}
function tono(f0, f1, dur, { tipo = 'sine', vol = 0.18, espera = 0 } = {}) {
  if (mudo || !ctx || ctx.state !== 'running') return;
  const t = ctx.currentTime + espera, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = tipo; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + dur);
}
const EFECTOS = {
  salto: () => tono(260, 560, 0.16, { tipo: 'triangle' }),
  aterriza: () => tono(140, 80, 0.07, { vol: 0.1 }),
  golpe: () => { tono(200, 55, 0.3, { tipo: 'square', vol: 0.14 }); tono(900, 200, 0.12, { tipo: 'sawtooth', vol: 0.06 }); },
  caida: () => { tono(500, 90, 0.4, { tipo: 'triangle' }); tono(120, 240, 0.2, { espera: 0.3, vol: 0.1 }); },
  cuenta: () => tono(440, 440, 0.18, { tipo: 'square', vol: 0.09 }),
  ya: () => tono(880, 880, 0.45, { tipo: 'square', vol: 0.11 }),
  meta: () => [392, 494, 587, 740, 988].forEach((f, i) => tono(f, f, 0.22, { tipo: 'triangle', espera: i * 0.1 })),
  boton: () => tono(600, 760, 0.07, { vol: 0.1 }),
  rebote: () => tono(180, 720, 0.32, { tipo: 'sine', vol: 0.2 }),
  pompa: () => tono(900, 1700, 0.06, { vol: 0.12 }),
};
export const sonar = (nombre) => EFECTOS[nombre]?.();
