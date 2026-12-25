// Aspecto de cada nivel (la parte de datos y física está en niveles.js).
import { crearEscenario } from './escena.js';
import { crearDecorado } from './decorado.js';
import { crearEscenario2 } from './escena2.js';
import { crearDecorado2 } from './decorado2.js';

export const ESCENAS = {
  1: { escenario: crearEscenario, decorado: crearDecorado, cielo: '#f6e7c8', burbujas: false },
  2: { escenario: crearEscenario2, decorado: crearDecorado2, cielo: '#cdeff2', burbujas: true },
};
