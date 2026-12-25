// Nombres sobre los corredores como capa DOM: tamaño fijo en pantalla y sin solaparse.
import * as THREE from 'three';
import { colocarEtiquetas } from './colocar-etiquetas.js';

const LEJOS = 34, DESDE = 24;

export function crearEtiquetas(capa) {
  let lista = [], memoria = new Map();
  const v = new THREE.Vector3();
  return {
    crear(corredores) {
      memoria = new Map();
      lista = corredores.map((c, i) => {
        const el = document.createElement('div');
        el.className = c.jugador ? 'nombre yo' : 'nombre';
        el.textContent = c.jugador ? 'TÚ' : c.nombre;
        return { id: String(i), el, yo: c.jugador, w: 0, h: 0, sube: null };
      });
      capa.replaceChildren(...lista.map((e) => e.el));
    },
    limpiar() { lista = []; capa.replaceChildren(); },
    /** posiciones[i] = posición dibujada del corredor i; `carrera` = false en los resultados. */
    actualizar(camara, posiciones, dt, carrera, bloqueos) {
      if (!lista.length) return;
      const ancho = innerWidth, alto = innerHeight;
      camara.updateMatrixWorld();
      const fondo = (p) => -v.copy(p).applyMatrix4(camara.matrixWorldInverse).z;
      const yo = posiciones[0], fondoYo = fondo(yo);
      const datos = lista.map((e, i) => {
        if (!e.w) { e.w = e.el.offsetWidth; e.h = e.el.offsetHeight; }
        const p = posiciones[i], d = camara.position.distanceTo(p), z = fondo(p);
        v.copy(p); v.y += 1.95; v.project(camara);
        // fuera: detrás de la cámara, pegados a ella, entre la cámara y el jugador, o muy lejos
        const oculta = v.z > 1 || z < 3 || (!e.yo && carrera && (z < fondoYo - 1.5 || d > LEJOS));
        e.tenue = e.yo ? 1 : Math.max(0, Math.min(1, (LEJOS - d) / (LEJOS - DESDE)));
        return { id: e.id, yo: e.yo, w: e.w, h: e.h, x: (v.x + 1) * ancho / 2, y: (1 - v.y) * alto / 2, orden: p.distanceTo(yo), oculta };
      });
      const sitio = colocarEtiquetas(datos, memoria, { dt, ancho, alto, bloqueos });
      lista.forEach((e, i) => {
        const s = sitio.get(e.id);
        // el ancla se sigue al instante; solo el cambio de altura es suave
        const sube = datos[i].y - s.y;
        e.sube = e.sube === null || !s.visible ? sube : e.sube + (sube - e.sube) * Math.min(1, dt * 18);
        e.el.style.transform = `translate(${Math.round(s.x - e.w / 2)}px, ${Math.round(datos[i].y - e.sube - e.h)}px)`;
        e.el.style.opacity = s.visible ? e.tenue : 0;
        e.el.classList.toggle('oculta', !s.visible);
      });
    },
  };
}
