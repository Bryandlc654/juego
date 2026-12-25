import * as THREE from 'three';

const COLORES = ['#e4644f', '#ffc93c', '#0f8f8c', '#5b2bd6', '#8fbf5a', '#fffdf5'];
export function crearConfeti(z, burbujas = false) {
  const n = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : burbujas ? 200 : 320;
  const m = new THREE.InstancedMesh(burbujas ? new THREE.SphereGeometry(0.08, 10, 8) : new THREE.PlaneGeometry(0.16, 0.24),
    new THREE.MeshBasicMaterial(burbujas ? { transparent: true, opacity: 0.6, depthWrite: false } : { side: THREE.DoubleSide }), n || 1);
  const o = new THREE.Object3D(), c = new THREE.Color();
  const p = Array.from({ length: n }, () => ({ x: (Math.random() - 0.5) * 14, y: Math.random() * 8, z: z + (Math.random() - 0.3) * 14, f: Math.random() * 7, v: 1 + Math.random() * 1.6 }));
  p.forEach((_, i) => m.setColorAt(i, c.set(burbujas ? ['#ffffff', '#bfe9ff', '#8fdcd8', '#ffd1ea'][i % 4] : COLORES[i % COLORES.length])));
  m.visible = false; m.frustumCulled = false;
  let t = 0;
  return {
    malla: m,
    lanzar() { m.visible = n > 0; },
    parar() { m.visible = false; },
    actualizar(dt) {
      if (!m.visible) return;
      t += dt;
      p.forEach((q, i) => {
        const y = (((q.y + (burbujas ? t : -t) * q.v) % 8) + 8) % 8;
        o.position.set(q.x + Math.sin(t * 2 + q.f) * 0.3, y, q.z); o.rotation.set(t * 3 + q.f, t * 2 + q.f, q.f);
        if (burbujas) o.scale.setScalar(0.6 + (i % 5) * 0.25);
        o.updateMatrix(); m.setMatrixAt(i, o.matrix);
      });
      m.instanceMatrix.needsUpdate = true;
    },
  };
}
