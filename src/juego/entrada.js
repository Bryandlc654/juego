// Teclado, ratón y táctil. Entrega direcciones relativas a la cámara.
export function crearEntrada({ lienzo, palanca, botonSalto, alGirar, alPausar, alReiniciar, alSilenciar }) {
  const teclas = new Set();
  let salto = false, joy = { x: 0, y: 0 }, idJoy = null, arrastre = null;
  const MOV = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight'];

  addEventListener('keydown', (e) => {
    if (e.code === 'Escape') { e.preventDefault(); if (!e.repeat) alPausar(); return; }
    if (e.code === 'KeyM' && !e.repeat) return alSilenciar();
    if (e.code === 'KeyR' && !e.repeat) return alReiniciar();
    const enBoton = e.target instanceof HTMLButtonElement;
    if (e.code === 'Space') { if (!enBoton) { e.preventDefault(); if (!e.repeat) salto = true; } return; }
    if (MOV.includes(e.code)) { e.preventDefault(); teclas.add(e.code); }
  });
  addEventListener('keyup', (e) => teclas.delete(e.code));
  addEventListener('blur', () => { teclas.clear(); joy = { x: 0, y: 0 }; });

  lienzo.addEventListener('pointerdown', (e) => { arrastre = { id: e.pointerId, x: e.clientX, y: e.clientY }; lienzo.setPointerCapture(e.pointerId); });
  lienzo.addEventListener('pointermove', (e) => {
    if (arrastre?.id !== e.pointerId) return;
    alGirar(e.clientX - arrastre.x, e.clientY - arrastre.y);
    arrastre.x = e.clientX; arrastre.y = e.clientY;
  });
  for (const t of ['pointerup', 'pointercancel']) lienzo.addEventListener(t, (e) => { if (arrastre?.id === e.pointerId) arrastre = null; });

  const perilla = palanca.firstElementChild;
  const mover = (e) => {
    const r = palanca.getBoundingClientRect(), R = r.width / 2;
    let x = (e.clientX - r.left - R) / (R * 0.7), y = (e.clientY - r.top - R) / (R * 0.7);
    const m = Math.hypot(x, y);
    if (m > 1) { x /= m; y /= m; }
    joy = { x, y };
    perilla.style.transform = `translate(${x * R * 0.55}px, ${y * R * 0.55}px)`;
  };
  palanca.addEventListener('pointerdown', (e) => { e.preventDefault(); idJoy = e.pointerId; palanca.setPointerCapture(idJoy); mover(e); });
  palanca.addEventListener('pointermove', (e) => { if (e.pointerId === idJoy) mover(e); });
  for (const t of ['pointerup', 'pointercancel']) palanca.addEventListener(t, (e) => {
    if (e.pointerId !== idJoy) return;
    idJoy = null; joy = { x: 0, y: 0 }; perilla.style.transform = '';
  });
  botonSalto.addEventListener('pointerdown', (e) => { e.preventDefault(); salto = true; });
  botonSalto.addEventListener('click', (e) => { if (e.detail === 0) salto = true; }); // activado con teclado

  return {
    /** Entrada del jugador en coordenadas del mundo; la pulsación de salto se consume una vez. */
    leer(yaw) {
      const k = (a, b) => (teclas.has(a) || teclas.has(b) ? 1 : 0);
      let der = k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft') + joy.x;
      let ade = k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown') - joy.y;
      const m = Math.hypot(der, ade);
      if (m > 1) { der /= m; ade /= m; }
      const s = salto; salto = false;
      return { x: Math.sin(yaw) * ade - Math.cos(yaw) * der, z: Math.cos(yaw) * ade + Math.sin(yaw) * der, saltar: s };
    },
    limpiar() { salto = false; },
  };
}
