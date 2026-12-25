// Animaciones por código. Cada pose devuelve rotaciones [x,y,z] en radianes por hueso.
import * as THREE from 'three';
const { sin, cos, PI, abs, max, min } = Math, T = PI * 2;
const suave = THREE.MathUtils.smoothstep;
const parpadeo = (t, c) => 1 - 0.9 * max(0, 1 - abs(t - c) / 0.07);

// brazos: `baja` pega el brazo al cuerpo (negativo lo levanta), `giro` lo balancea, `codo` flexiona al frente
const brazos = (l, r) => ({
  brazoL: [l[1], 0, -l[0]], brazoR: [r[1], 0, r[0]], codoL: l[2], codoR: r[2],
});
const POSES = {
  reposo: [2.4, true, (t) => {
    const s = sin((t / 2.4) * T), k = parpadeo(t, 1.5);
    return { y: s * 0.006, torso: [s * 0.025, 0, 0], cabeza: [-s * 0.03, 0, sin((t / 2.4) * T + 1) * 0.03],
      ...brazos([0.42 + s * 0.05, 0, 0.35], [0.42 + s * 0.05, 0, 0.35]),
      orejaL: [0, 0, s * 0.05], orejaR: [0, 0, -s * 0.05], cola1: [0, s * 0.25, 0], cola2: [0, sin((t / 2.4) * T - 0.8) * 0.3, 0],
      bufanda: [-0.75 + s * 0.05, 0, 0], ojos: k };
  }],
  correr: [0.56, true, (t) => {
    const f = (t / 0.56) * T, s = sin(f), d = sin(f * 2);
    return { y: abs(cos(f)) * 0.075 - 0.01, cadera: [0.14, s * 0.12, 0], torso: [0.1, -s * 0.22, s * 0.04], cabeza: [-0.2 + d * 0.03, s * 0.1, -s * 0.05],
      piernaL: [-s * 1.05, 0, 0], piernaR: [s * 1.05, 0, 0],
      pieL: [0.25 + max(0, -cos(f)) * 0.0 + max(0, cos(f)) * 0.95, 0, 0], pieR: [0.25 + max(0, -cos(f)) * 0.95, 0, 0],
      ...brazos([0.4, s * 0.95, 1.3], [0.4, -s * 0.95, 1.3]),
      orejaL: [-0.18 + d * 0.12, 0, 0], orejaR: [-0.18 + d * 0.12, 0, 0],
      cola1: [0.1 + d * 0.12, s * 0.25, 0], cola2: [d * 0.15, sin(f - 1) * 0.35, 0], bufanda: [d * 0.14, s * 0.15, 0] };
  }],
  saltar: [0.8, false, (t) => {
    const u = t / 0.8, ag = suave(u, 0, 0.15) * (1 - suave(u, 0.15, 0.32)), a = suave(u, 0.18, 0.42);
    return { y: -ag * 0.07, cadera: [ag * 0.2 - a * 0.05, 0, 0], torso: [ag * 0.25 - a * 0.1, 0, 0], cabeza: [-ag * 0.2 - a * 0.1, 0, 0],
      piernaL: [-ag * 0.7 - a * 0.95, 0, 0], pieL: [ag * 1.1 + a * 1.2, 0, 0], piernaR: [-ag * 0.7 + a * 0.45, 0, 0], pieR: [ag * 1.1 + a * 0.6, 0, 0],
      ...brazos([0.4 - a * 1.7, ag * 0.8, 0.3], [0.4 - a * 1.7, ag * 0.8, 0.3]),
      orejaL: [-a * 0.1, 0, -a * 0.2], orejaR: [-a * 0.1, 0, a * 0.2], cola1: [-a * 0.45, 0, 0], cola2: [-a * 0.3, 0, 0], bufanda: [-0.75 + a * 1.2, 0, 0] };
  }],
  caer: [0.5, true, (t) => {
    const f = (t / 0.5) * T, s = sin(f), c = cos(f);
    return { y: 0, cadera: [0.1, 0, s * 0.06], cabeza: [0.12, 0, -s * 0.06],
      ...brazos([-1.1 + s * 0.4, c * 0.4, 0.2], [-1.1 - s * 0.4, -c * 0.4, 0.2]),
      piernaL: [s * 0.45, 0, 0.15], piernaR: [-s * 0.45, 0, -0.15], pieL: [0.5 - c * 0.3, 0, 0], pieR: [0.5 + c * 0.3, 0, 0],
      orejaL: [0, 0, 0.25 + s * 0.08], orejaR: [0, 0, -0.25 - s * 0.08], cola1: [-0.6, s * 0.2, 0], bufanda: [0.9 + c * 0.1, 0, 0] };
  }],
  golpe: [0.9, false, (t) => {
    const u = t / 0.9, e = suave(u, 0, 0.12) * (1 - suave(u, 0.55, 1)), v = sin(u * 26) * e;
    return { y: -e * 0.03, cadera: [-e * 0.35, 0, v * 0.12], torso: [-e * 0.25, v * 0.1, 0], cabeza: [e * 0.3, v * 0.25, v * 0.2],
      ...brazos([0.42 - e * 1.2, -e * 0.5, 0.35], [0.42 - e * 1.2, -e * 0.5, 0.35]),
      piernaL: [-e * 0.5, 0, e * 0.15], piernaR: [e * 0.3, 0, -e * 0.15], pieL: [e * 0.3, 0, 0], pieR: [e * 0.3, 0, 0],
      orejaL: [0, 0, -v * 0.3], orejaR: [0, 0, -v * 0.3], bufanda: [-0.75 + e * 0.6, 0, 0], ojos: 1 - e * 0.85 };
  }],
  victoria: [1.2, true, (t) => {
    const f = (t / 1.2) * T, h = abs(sin(f)), s = sin(f), p = 1 - h;
    return { y: h * 0.2 - p * p * 0.03, cadera: [0, s * 0.15, 0], torso: [-0.08, 0, s * 0.08], cabeza: [-0.12, 0, s * 0.12],
      ...brazos([-1.55 + s * 0.2, 0, 0.25], [-1.55 - s * 0.2, 0, 0.25]),
      piernaL: [-h * 0.5, 0, h * 0.2], piernaR: [-h * 0.5, 0, -h * 0.2], pieL: [h * 0.95, 0, 0], pieR: [h * 0.95, 0, 0],
      orejaL: [0, 0, cos(f * 2) * 0.14], orejaR: [0, 0, -cos(f * 2) * 0.14], cola1: [-0.2, sin(f * 2) * 0.4, 0], cola2: [0, sin(f * 2 - 1) * 0.4, 0],
      bufanda: [-0.5 - cos(f * 2) * 0.3, 0, 0] };
  }],
  conducir: [1.2, true, (t) => { // sentado: el juego pone el kart debajo
    const f = (t / 1.2) * T, s = sin(f);
    return { y: sin(f * 3) * 0.005, torso: [0.06, 0, s * 0.03], cabeza: [-0.04, s * 0.06, -s * 0.03],
      ...brazos([0.45, -0.85 + s * 0.12, 0.55], [0.45, -0.85 - s * 0.12, 0.55]),
      piernaL: [-1.35, 0, 0.12], piernaR: [-1.35, 0, -0.12], pieL: [0.2, 0, 0], pieR: [0.2, 0, 0],
      orejaL: [-0.15 + sin(f * 3) * 0.04, 0, 0], orejaR: [-0.15 + sin(f * 3) * 0.04, 0, 0], cola1: [-0.35, s * 0.2, 0], bufanda: [sin(f * 3) * 0.12, s * 0.12, 0] };
  }],
};

export function crearClips(huesos) {
  const ejeCodo = { L: new THREE.Vector3(-0.68, -0.73, 0).normalize(), R: new THREE.Vector3(-0.68, 0.73, 0).normalize() };
  return Object.entries(POSES).map(([nombre, [dur, , pose]]) => {
    const n = Math.round(dur * 30), tiempos = [], rot = {}, y = [], ojos = [];
    for (let i = 0; i <= n; i++) {
      const t = (i / n) * dur, p = pose(t); tiempos.push(t);
      for (const h of Object.keys(huesos)) {
        if (h.startsWith('ojo')) continue;
        const q = new THREE.Quaternion();
        if (h.startsWith('antebrazo')) q.setFromAxisAngle(ejeCodo[h.at(-1)], p['codo' + h.at(-1)] ?? 0);
        else q.setFromEuler(new THREE.Euler(...(p[h] ?? [0, 0, 0])));
        (rot[h] ??= []).push(...q.toArray());
      }
      y.push(0, huesos.cadera.position.y + (p.y ?? 0), 0);
      ojos.push(1, p.ojos ?? 1, 1);
    }
    return new THREE.AnimationClip(nombre, dur, [
      ...Object.entries(rot).map(([h, v]) => new THREE.QuaternionKeyframeTrack(`${h}.quaternion`, tiempos, v)),
      new THREE.VectorKeyframeTrack('cadera.position', tiempos, y),
      ...['ojoL', 'ojoR'].map((h) => new THREE.VectorKeyframeTrack(`${h}.scale`, tiempos, ojos)),
    ]);
  });
}
