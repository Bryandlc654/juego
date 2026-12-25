// Interfaz DOM: marcador, barra de avance, cuenta atrás y resultados.
import { PERSONAJES } from '../personajes-datos.js';

const $ = (id) => document.getElementById(id);
export const formato = (s) => {
  const decimas = Math.round(Math.max(0, s) * 10);
  return `${Math.floor(decimas / 600)}:${((decimas % 600) / 10).toFixed(1).padStart(4, '0')}`;
};
const colorDe = (c) => PERSONAJES.find((p) => p.id === c.personaje).color;
const escapar = (s) => String(s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const poner = (el, t) => { if (el.textContent !== t) el.textContent = t; };

export function mejorTiempo(nivel, nuevo) {
  // v2: la dificultad subió; los récords anteriores se conservan en su clave y no se comparan
  const clave = `patatrote.mejor${nivel}.v2`;
  let mejor = null;
  try {
    mejor = parseFloat(localStorage.getItem(clave)) || null;
    if (nuevo && (!mejor || nuevo < mejor)) localStorage.setItem(clave, String(nuevo));
  } catch { /* sin almacenamiento */ }
  return mejor;
}

export function crearHud() {
  let puntos = [], filas = '';
  return {
    preparar(corredores) {
      $('barra').replaceChildren(...[...corredores].reverse().map((c) => {
        const i = document.createElement('i');
        i.style.background = c.jugador ? '#ffd23f' : colorDe(c);
        if (c.jugador) i.className = 'yo';
        return i;
      }));
      puntos = [...$('barra').children].reverse();
      filas = '';
      poner($('record'), '');
    },
    actualizar(carrera) {
      const c = carrera.jugador;
      poner($('posicion'), `${carrera.clasificacion().indexOf(c) + 1}/8`);
      poner($('tiempo'), formato(c.tiempo ?? Math.max(0, carrera.t)));
      carrera.corredores.forEach((k, i) => { puntos[i].style.left = `${Math.max(0, Math.min(1, k.avance / carrera.nivel.metaZ)) * 100}%`; });
    },
    aviso(texto) { const a = $('aviso'); poner(a, texto); a.hidden = !texto; },
    tabla(carrera) {
      const html = carrera.clasificacion().map((c, i) =>
        `<tr class="${c.jugador ? 'yo' : ''}"><td>${i + 1}</td><th scope="row"><i style="background:${colorDe(c)}"></i>${escapar(c.nombre)}</th><td>${c.tiempo === null ? 'en carrera…' : formato(c.tiempo)}</td></tr>`).join('');
      if (html !== filas) $('filas').innerHTML = filas = html;
    },
    sinRecord() { poner($('record'), ''); },
    record(tiempo, previo) {
      poner($('record'), !previo || tiempo < previo ? `¡Nuevo mejor tiempo: ${formato(tiempo)}!` : `Tu mejor tiempo: ${formato(previo)}`);
    },
  };
}
