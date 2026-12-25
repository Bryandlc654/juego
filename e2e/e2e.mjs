// E2E real de Patatrote multijugador: servidor + navegador headless (anfitrión + 4 móviles).
// Cada dispositivo es un navegador/perfil independiente, como en la vida real (misma Wi-Fi).
// Ejecuta: npm run e2e  (compila antes con Vite y levanta el servidor en un puerto libre)
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { PNG } from 'pngjs';
import jsQR from 'jsqr';
import { crearServidor } from '../servidor/servidor.mjs';
import { lanzarNavegador, esperar } from './cdp.mjs';

const capturas = process.env.E2E_CAPTURAS || join(tmpdir(), 'patatrote-e2e-capturas');
mkdirSync(capturas, { recursive: true });
const paso = (texto) => console.log(`• ${texto}`);
const pulsar = (pag, selector) => pag.evaluar(`(() => { const e = document.querySelector(${JSON.stringify(selector)}); if (!e) throw new Error('Falta ${selector}'); e.click(); return true; })()`);
const escribir = (pag, selector, valor) => pag.evaluar(`(() => {
  const e = document.querySelector(${JSON.stringify(selector)});
  e.value = ${JSON.stringify(valor)};
  e.dispatchEvent(new Event('input', { bubbles: true }));
  e.dispatchEvent(new Event('change', { bubbles: true }));
  return e.value;
})()`);
const visible = (pag, selector) => pag.evaluar(`(() => { const e = document.querySelector(${JSON.stringify(selector)}); return !!e && e.getClientRects().length > 0 && getComputedStyle(e).display !== 'none'; })()`);
const corredoresHost = (pag) => pag.evaluar('window.__juego.corredores');
async function leerQR(pag) {
  const dataUrl = await pag.evaluar("document.getElementById('lobby-qr').toDataURL('image/png')");
  const png = PNG.sync.read(Buffer.from(dataUrl.split(',')[1], 'base64'));
  return jsQR(new Uint8ClampedArray(png.data), png.width, png.height)?.data ?? null;
}

async function agarrarJoystick(pag, dx, dy) {
  const r = await pag.rect('#joystick');
  assert.ok(r, 'joystick visible');
  await pag.tocar('touchStart', [{ x: r.x, y: r.y, id: 1 }]);
  await esperar(40);
  await pag.tocar('touchMove', [{ x: r.x + dx * r.w, y: r.y + dy * r.h, id: 1 }]);
}
const soltarJoystick = (pag) => pag.tocar('touchEnd', []);

async function main() {
  const { server, cerrar } = crearServidor();
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  const base = `http://127.0.0.1:${server.address().port}`;
  const naves = [];
  const navegar = async () => { const n = await lanzarNavegador(); naves.push(n); return n; };
  const paginas = [];
  const abrir = async (nav, opciones) => { const p = await nav.nuevaPagina(opciones); paginas.push(p); return p; };

  try {
    // ---------- 1. Anfitrión: título, botón multijugador y lobby ----------
    paso('Abriendo anfitrión en /?tramo=7 (cerca de meta para una carrera E2E rápida)');
    const navHost = await navegar();
    const host = await abrir(navHost, { ancho: 1280, alto: 720 });
    await host.navegar(`${base}/?tramo=7`);
    await host.hasta("document.body.classList.contains('listo') && window.__juego.fase === 'titulo'", { texto: 'título listo' });
    await host.hasta("document.getElementById('multijugador').hidden === false", { texto: 'botón multijugador visible (servidor detectado)' });
    assert.equal(await host.evaluar('window.__juego.modo'), 'individual');
    assert.equal(await host.evaluar('window.__juego.sala.jugadores.length'), 0);

    await pulsar(host, '#multijugador');
    await host.hasta("document.body.classList.contains('en-lobby') && getComputedStyle(document.getElementById('lobby')).display !== 'none'", { texto: 'lobby visible' });
    const urlsMando = (await host.evaluar("document.getElementById('lobby-url').textContent")).split('\n');
    assert.ok(urlsMando.length >= 1);
    for (const u of urlsMando) assert.match(u, /^http:\/\/.+:\d+\/mando\.html\?sala=patatrote$/);
    paso(`URL para móviles mostrada en el lobby: ${urlsMando[0]}`);
    const qrLeido = await leerQR(host);
    assert.equal(qrLeido, urlsMando[0], 'el QR del lobby decodifica exactamente a la URL del mando');
    const cajaQR = await host.rect('#lobby-qr');
    assert.ok(cajaQR.w >= 120 && Math.abs(cajaQR.w - cajaQR.h) < 2, `QR visible y cuadrado (${cajaQR.w}x${cajaQR.h})`);
    paso('QR del lobby verificado con lector real (jsQR): apunta a la URL del mando');
    assert.equal(await host.evaluar("document.getElementById('iniciar-multi').disabled"), true, 'iniciar deshabilitado sin jugadores');
    assert.ok(await visible(host, '.sala-vacia'));

    // ---------- 2. Cuatro móviles (cada uno su propio navegador/perfil) se unen ----------
    const definiciones = [
      { nombre: 'Ana', personaje: 'lumo' },
      { nombre: 'Beto', personaje: 'tanko' },
      { nombre: 'Caro', personaje: 'croki' },
      { nombre: 'Dani', personaje: 'chispa' },
    ];
    const phones = [];
    const navesPhone = [];
    for (const def of definiciones) {
      const navPh = await navegar();
      navesPhone.push(navPh);
      const ph = await abrir(navPh, { ancho: 390, alto: 844, movil: true, touch: true, escala: 2 });
      await ph.navegar(`${base}/mando.html?sala=patatrote`);
      await ph.hasta("document.querySelectorAll('#personajes .personaje').length === 4 && getComputedStyle(document.getElementById('entrada')).display !== 'none'", { texto: `formulario móvil ${def.nombre}` });
      await escribir(ph, '#nombre', def.nombre);
      await pulsar(ph, `#personajes button[data-v="${def.personaje}"]`);
      assert.equal(await ph.evaluar(`document.querySelector('#personajes button[data-v="${def.personaje}"]').getAttribute('aria-pressed')`), 'true');
      await pulsar(ph, '#entrar');
      await ph.hasta("getComputedStyle(document.getElementById('sala')).display !== 'none' && document.getElementById('sala-nombre').textContent.length > 0", { texto: `sala móvil ${def.nombre}` });
      assert.equal(await ph.evaluar("document.getElementById('sala-nombre').textContent"), def.nombre);
      await host.hasta(`[...document.querySelectorAll('#sala-jugadores .jugador-sala')].filter((c) => !c.classList.contains('desconectado') && c.textContent.includes(${JSON.stringify(def.nombre)})).length === 1`, { texto: `tarjeta de ${def.nombre} en el lobby` });
      phones.push(ph);
    }
    await host.hasta("document.querySelectorAll('#sala-jugadores .jugador-sala').length === 4 && !document.getElementById('iniciar-multi').disabled", { texto: '4 jugadores conectados y botón iniciar activo' });

    // Edición en vivo en el lobby: nombre y personaje
    paso('Probando cambio de nombre y personaje desde el móvil de Dani');
    await escribir(phones[3], '#sala-input', 'Dani2');
    await pulsar(phones[3], '#sala-personajes button[data-v="croki"]');
    await host.hasta("[...document.querySelectorAll('#sala-jugadores .jugador-sala')].some((c) => c.textContent.includes('Dani2') && c.textContent.includes('Croki'))", { texto: 'Dani2/Croki reflejado en el anfitrión' });
    await host.captura(join(capturas, '01-lobby.png'));

    // ---------- 3. Iniciar carrera multijugador ----------
    paso('Iniciando carrera multijugador desde el anfitrión');
    await pulsar(host, '#iniciar-multi');
    await host.hasta("window.__juego.modo === 'multijugador' && window.__juego.fase === 'cuenta'", { texto: 'fase cuenta multijugador' });
    assert.equal(await host.evaluar('window.__juego.camaras'), 4);
    assert.equal(await host.evaluar('window.__juego.cuadrantes'), 4);
    const estadoCuatro = await host.evaluar(`(() => {
      const c = window.__juego.corredores;
      return {
        humanos: c.filter((x) => x.humano).slice(0, 4).map((x) => [x.nombre, x.personaje]),
        cuadrantes: [...document.querySelectorAll('#cuadrantes .cuadrante-hud')].map((e) => ({ nombre: e.querySelector('b').textContent, rect: e.getBoundingClientRect().toJSON() })),
        visibles: getComputedStyle(document.getElementById('cuadrantes')).display,
        etiquetas: getComputedStyle(document.getElementById('etiquetas')).display,
        hud: getComputedStyle(document.getElementById('hud')).display,
      };
    })()`);
    assert.deepEqual(estadoCuatro.humanos, [['Ana', 'lumo'], ['Beto', 'tanko'], ['Caro', 'croki'], ['Dani2', 'croki']]);
    assert.equal(estadoCuatro.visibles, 'block');
    assert.equal(estadoCuatro.etiquetas, 'none');
    assert.equal(estadoCuatro.hud, 'none');
    assert.deepEqual(estadoCuatro.cuadrantes.map((c) => c.nombre), ['Ana', 'Beto', 'Caro', 'Dani2']);
    // 2x2: dos arriba y dos abajo, mitades exactas de 640x360
    const rects = estadoCuatro.cuadrantes.map((c) => c.rect);
    assert.deepEqual(rects.map((r) => [r.width, r.height]), [[640, 360], [640, 360], [640, 360], [640, 360]]);
    assert.deepEqual(rects.map((r) => [r.x, r.y]), [[0, 0], [640, 0], [0, 360], [640, 360]]);

    // Los 4 móviles pasan a la pantalla de mando
    for (const [i, ph] of phones.entries()) {
      await ph.hasta(`getComputedStyle(document.getElementById('juego')).display !== 'none' && document.getElementById('juego-nombre').textContent === ${JSON.stringify(['Ana', 'Beto', 'Caro', 'Dani2'][i])}`, { texto: `móvil ${i + 1} en pantalla de juego`, timeout: 5000 });
      assert.equal(await visible(ph, '#sala'), false);
    }
    // En cuenta los controles están inactivos
    if (await host.evaluar('window.__juego.fase') === 'cuenta') {
      assert.equal(await phones[0].evaluar("document.getElementById('saltar').classList.contains('inactivo')"), true);
    }
    await host.hasta("window.__juego.fase === 'carrera' && window.__juego.tiempo > 0.25", { texto: 'carrera iniciada', timeout: 8000 });
    for (const ph of phones) {
      assert.equal(await ph.evaluar("document.getElementById('saltar').classList.contains('inactivo')"), false);
    }

    // El mando no debe permitir zoom por pinza ni por doble toque
    paso('Comprobando que el mando bloquea zoom por pinza y doble toque');
    const metaMando = await phones[0].evaluar("document.querySelector('meta[name=viewport]').content");
    assert.match(metaMando, /maximum-scale=1/);
    assert.match(metaMando, /user-scalable=no/);
    assert.equal(await phones[0].evaluar("getComputedStyle(document.getElementById('juego')).touchAction"), 'none', 'en juego no se permite ningún gesto táctil del navegador');
    assert.equal(await phones[0].evaluar('getComputedStyle(document.body).touchAction'), 'pan-y', 'el lobby solo permite desplazamiento vertical, sin zoom');
    await phones[0].send('Input.synthesizePinchGesture', { x: 195, y: 380, scaleFactor: 2.5, relativeSpeed: 800, gestureSourceType: 'touch' });
    await esperar(450);
    assert.equal(await phones[0].evaluar('visualViewport.scale'), 1, 'la pinza no debe hacer zoom en el mando');
    await phones[0].send('Input.synthesizeTapGesture', { x: 195, y: 420, duration: 50, tapCount: 2, gestureSourceType: 'touch' });
    await esperar(350);
    assert.equal(await phones[0].evaluar('visualViewport.scale'), 1, 'el doble toque no debe hacer zoom en el mando');

    // ---------- 4. Movimiento simultáneo de los 4 móviles ----------
    paso('Los 4 móviles empujan la palanca hacia adelante a la vez');
    const inicio = await corredoresHost(host);
    await Promise.all(phones.map((ph) => agarrarJoystick(ph, 0, -0.42)));
    await host.hasta("window.__juego.entradas.length === 4 && window.__juego.entradas.every((e) => e.jy < -0.2)", { texto: 'las 4 entradas hacia adelante llegan al anfitrión', timeout: 6000 });
    const tAvance = await host.evaluar('window.__juego.tiempo');
    await host.hasta(`window.__juego.tiempo >= ${tAvance + 0.9}`, { texto: '0,9 s de avance simulado', timeout: 6000 });
    const trasAvanzar = await corredoresHost(host);
    await Promise.all(phones.map((ph) => soltarJoystick(ph)));
    await host.hasta("window.__juego.entradas.every((e) => e.jx === 0 && e.jy === 0)", { texto: 'mandos sueltos', timeout: 6000 });
    for (let i = 0; i < 4; i++) {
      const dz = trasAvanzar[i].z - inicio[i].z;
      assert.ok(dz > 2.5, `${definiciones[i].nombre} avanzó solo ${dz.toFixed(2)}`);
      assert.ok(Math.abs(trasAvanzar[i].x - inicio[i].x) < 0.7, `${definiciones[i].nombre} se desvió en x`);
    }
    // La interfaz de cada móvil recibe puesto y tiempo del anfitrión
    for (const ph of phones) {
      await ph.hasta("document.getElementById('juego-puesto').textContent.includes('de 8') && document.getElementById('juego-tiempo').textContent !== '0:00.0'", { texto: 'marcador del móvil actualizado', timeout: 4000 });
    }
    assert.equal(await host.evaluar('window.__juego.fase'), 'carrera', 'la carrera sigue en marcha tras soltar');
    await host.captura(join(capturas, '02-carrera-4-cuadrantes.png'));
    await phones[0].captura(join(capturas, '03-mando-ana.png'));
    const tFreno = await host.evaluar('window.__juego.tiempo');
    await host.hasta(`window.__juego.tiempo >= ${tFreno + 0.35}`, { texto: 'frenado tras soltar', timeout: 4000 });

    // ---------- 5. Movimientos independientes y salto ----------
    paso('Con los móviles quietos: Ana se desplaza a la derecha y Beto salta');
    const antesGiro = await corredoresHost(host);
    await agarrarJoystick(phones[0], 0.42, 0);
    await host.hasta("window.__juego.entradas[0].jx > 0.3 && Math.abs(window.__juego.entradas[0].jy) < 0.05", { texto: 'entrada lateral de Ana', timeout: 6000 });
    const tGiro = await host.evaluar('window.__juego.tiempo');
    await host.hasta(`window.__juego.tiempo >= ${tGiro + 0.55}`, { texto: '0,55 s de desplazamiento lateral', timeout: 5000 });
    const trasGiro = await corredoresHost(host);
    await soltarJoystick(phones[0]);
    await host.hasta("window.__juego.entradas[0].jx === 0 && window.__juego.entradas[0].jy === 0", { texto: 'Ana suelta la palanca', timeout: 6000 });
    assert.ok(trasGiro[0].x < antesGiro[0].x - 1.2, `Ana debió moverse a la derecha en pantalla (x menor): ${antesGiro[0].x.toFixed(2)} -> ${trasGiro[0].x.toFixed(2)}`);
    assert.ok(Math.abs(trasGiro[0].z - antesGiro[0].z) < 0.8, 'Ana no debería avanzar apenas con la palanca lateral');
    for (let i = 1; i < 4; i++) {
      assert.ok(Math.abs(trasGiro[i].z - antesGiro[i].z) < 0.35, `corredor ${i} no debió moverse`);
    }
    await esperar(300);
    const yAntes = (await corredoresHost(host)).map((c) => c.y);
    const rectSalto = await phones[1].rect('#saltar');
    await phones[1].tocar('touchStart', [{ x: rectSalto.x, y: rectSalto.y, id: 2 }]);
    await esperar(40);
    await phones[1].tocar('touchEnd', []);
    let altoBeto = 0, altoOtros = 0;
    for (let k = 0; k < 40; k++) {
      const cs = await corredoresHost(host);
      altoBeto = Math.max(altoBeto, cs[1].y - yAntes[1]);
      altoOtros = Math.max(altoOtros, cs[2].y - yAntes[2], cs[3].y - yAntes[3]);
      await esperar(30);
    }
    assert.ok(altoBeto > 0.7, `Beto debió saltar; altura ${altoBeto.toFixed(2)}`);
    assert.ok(altoOtros < 0.2, `Caro y Dani no debieron saltar; ${altoOtros.toFixed(2)}`);

    // ---------- 6. Terminar la carrera (tramo Meta) y ver resultados ----------
    paso('Todos avanzan hasta la meta para probar resultados');
    await Promise.all(phones.map((ph) => agarrarJoystick(ph, 0, -0.45)));
    await host.hasta("window.__juego.fase === 'resultados'", { texto: 'resultados de la carrera', timeout: 20000 });
    await Promise.all(phones.map((ph) => soltarJoystick(ph)));
    const res = await host.evaluar(`(() => ({
      display: getComputedStyle(document.getElementById('resultados')).display,
      filas: [...document.querySelectorAll('#filas tr')].map((tr) => ({ yo: tr.classList.contains('yo'), texto: tr.textContent })),
      cambiar: document.getElementById('cambiar').textContent,
      siguienteHidden: document.getElementById('siguiente').hidden,
      record: document.getElementById('record').textContent,
    }))()`);
    assert.notEqual(res.display, 'none');
    assert.equal(res.filas.length, 8);
    const humanas = res.filas.filter((f) => f.yo);
    assert.equal(humanas.length, 4);
    for (const nombre of ['Ana', 'Beto', 'Caro', 'Dani2']) {
      assert.ok(humanas.some((f) => f.texto.includes(nombre) && /\d:\d\d\.\d/.test(f.texto)), `fila de ${nombre} con tiempo: ${humanas.map((h) => h.texto).join(' | ')}`);
    }
    assert.equal(res.cambiar, 'Volver al lobby');
    assert.equal(res.siguienteHidden, false);
    assert.equal(res.record, '');
    // Los móviles muestran su puesto y tiempo
    for (const ph of phones) {
      await ph.hasta("/Puesto \\d+º · \\d:\\d\\d\\.\\d/.test(document.getElementById('juego-aviso').textContent)", { texto: 'resultado en el móvil' });
      assert.equal(await ph.evaluar("document.getElementById('saltar').classList.contains('inactivo')"), true);
    }
    await host.captura(join(capturas, '04-resultados.png'));

    // ---------- 7. «Otra vez», pausa, reanudar, salir al inicio y volver al lobby ----------
    paso('Probando «Otra vez» en multijugador, pausa, reanudar y salir al inicio');
    await pulsar(host, '#otra');
    await host.hasta("window.__juego.modo === 'multijugador' && window.__juego.fase === 'cuenta' && window.__juego.cuadrantes === 4 && window.__juego.corredores[0].tiempo === null", { texto: 'revánspera en cuenta con los mismos 4 jugadores' });
    await host.hasta("window.__juego.fase === 'carrera' && window.__juego.tiempo > 0.15", { texto: 'revánspera en marcha', timeout: 8000 });
    for (const ph of phones) {
      await ph.hasta("getComputedStyle(document.getElementById('juego')).display !== 'none' && !document.getElementById('saltar').classList.contains('inactivo')", { texto: 'móviles listos en la revánspera' });
    }
    await pulsar(host, '#pausar');
    await host.hasta("document.body.classList.contains('pausa') && getComputedStyle(document.getElementById('pausa')).display !== 'none'", { texto: 'menú de pausa visible' });
    const tPausa = await host.evaluar('window.__juego.tiempo');
    await esperar(350);
    assert.equal(await host.evaluar('window.__juego.tiempo'), tPausa, 'la pausa debe congelar la carrera');
    await pulsar(host, '#seguir');
    await host.hasta("!document.body.classList.contains('pausa')", { texto: 'pausa reanudada' });
    await host.hasta(`window.__juego.tiempo > ${tPausa + 0.15}`, { texto: 'la carrera continúa tras reanudar' });
    await pulsar(host, '#pausar');
    await host.hasta("document.body.classList.contains('pausa')", { texto: 'pausa de nuevo' });
    await pulsar(host, '#salir');
    await host.hasta("window.__juego.fase === 'titulo' && window.__juego.modo === 'individual' && !document.body.classList.contains('pausa')", { texto: 'vuelta al título tras salir de la pausa' });
    await host.hasta("document.getElementById('multijugador').hidden === false && getComputedStyle(document.getElementById('titulo')).display !== 'none'", { texto: 'título visible con botón multijugador' });
    for (const ph of phones) {
      await ph.hasta("getComputedStyle(document.getElementById('sala')).display !== 'none' && getComputedStyle(document.getElementById('juego')).display === 'none'", { texto: 'móvil devuelto al lobby tras salir' });
    }
    await pulsar(host, '#multijugador');
    await host.hasta("document.body.classList.contains('en-lobby') && document.querySelectorAll('#sala-jugadores .jugador-sala').length === 4 && !document.getElementById('iniciar-multi').disabled", { texto: 'lobby reabierto con los 4 jugadores' });

    paso('Un móvil sale con el botón Salir y vuelve a entrar');
    await pulsar(phones[3], '#salir');
    await phones[3].hasta("getComputedStyle(document.getElementById('entrada')).display !== 'none' && getComputedStyle(document.getElementById('sala')).display === 'none'", { texto: 'Dani2 sale al formulario' });
    await host.hasta("[...document.querySelectorAll('#sala-jugadores .jugador-sala')].filter((c) => !c.classList.contains('desconectado')).length === 3", { texto: 'el lobby queda con 3 jugadores' });
    await pulsar(phones[3], '#entrar');
    await phones[3].hasta("getComputedStyle(document.getElementById('sala')).display !== 'none'", { texto: 'Dani2 vuelve a entrar' });
    await host.hasta("document.querySelectorAll('#sala-jugadores .jugador-sala').length === 4 && [...document.querySelectorAll('#sala-jugadores .jugador-sala')].some((c) => c.textContent.includes('Dani2') && c.textContent.includes('Croki')) && !document.getElementById('iniciar-multi').disabled", { texto: 'lobby de nuevo con 4 jugadores' });

    // ---------- 8. Segunda carrera: desconexión a IA y reconexión ----------
    paso('Segunda carrera: cerrando el móvil de Dani2 a mitad de carrera y reconectándolo');
    await pulsar(host, '#iniciar-multi');
    await host.hasta("window.__juego.modo === 'multijugador' && window.__juego.fase === 'cuenta'", { texto: 'segunda carrera en cuenta' });
    await host.hasta("window.__juego.fase === 'carrera'", { texto: 'segunda carrera en marcha', timeout: 8000 });
    await host.hasta("window.__juego.corredores.filter((c) => c.humano).length === 4", { texto: '4 humanos en la segunda carrera' });
    await phones[3].cerrar();
    await host.hasta("window.__juego.corredores[3].ia === true && window.__juego.corredores[3].abandonado === true", { texto: 'la IA toma el control de Dani2 al desconectarse', timeout: 5000 });
    await host.hasta("[...document.querySelectorAll('#cuadrantes .cuadrante-hud b')][3].textContent.includes('(IA)')", { texto: 'rótulo (IA) en el cuadrante de Dani2' });
    // Reconectar en el mismo navegador/perfil: recuerda id, nombre y personaje
    const phone4b = await abrir(navesPhone[3], { ancho: 390, alto: 844, movil: true, touch: true, escala: 2 });
    await phone4b.navegar(`${base}/mando.html?sala=patatrote`);
    await phone4b.hasta("getComputedStyle(document.getElementById('juego')).display !== 'none' && document.getElementById('juego-nombre').textContent === 'Dani2'", { texto: 'Dani2 reconectado a la carrera en curso (auto-unión)' });
    await host.hasta("window.__juego.corredores[3].ia === false && window.__juego.corredores[3].abandonado === false", { texto: 'control humano restaurado al reconectar', timeout: 5000 });
    await host.hasta("[...document.querySelectorAll('#cuadrantes .cuadrante-hud b')][3].textContent === 'Dani2'", { texto: 'rótulo sin (IA)' });
    // El mando reconectado vuelve a mover a su personaje
    await phone4b.hasta("document.getElementById('saltar').classList.contains('inactivo') === false", { texto: 'controles activos tras reconectar' });
    const tRec = await host.evaluar('window.__juego.tiempo');
    const antesReconectado = (await corredoresHost(host))[3].z;
    await agarrarJoystick(phone4b, 0, -0.42);
    await host.hasta("window.__juego.entradas[3].jy < -0.2", { texto: 'entrada del mando reconectado', timeout: 6000 });
    await host.hasta(`window.__juego.tiempo >= ${tRec + 0.6}`, { texto: 'avance del reconectado', timeout: 5000 });
    const trasReconectado = (await corredoresHost(host))[3].z;
    await soltarJoystick(phone4b);
    assert.ok(trasReconectado > antesReconectado + 1.5, `Dani2 reconectado avanzó ${(trasReconectado - antesReconectado).toFixed(2)}`);

    // Terminar la segunda carrera y pasar al nivel 2 con «Siguiente nivel»
    paso('Terminando la segunda carrera y pasando al nivel 2 con «Siguiente nivel»');
    const activos = [...phones.slice(0, 3), phone4b];
    await Promise.all(activos.map((ph) => agarrarJoystick(ph, 0, -0.45)));
    await host.hasta("window.__juego.fase === 'resultados'", { texto: 'resultados de la segunda carrera', timeout: 20000 });
    await Promise.all(activos.map((ph) => soltarJoystick(ph)));
    assert.equal(await host.evaluar("document.querySelectorAll('#filas tr.yo').length"), 4);
    await pulsar(host, '#siguiente');
    await host.hasta("window.__juego.nivel === 2 && document.body.dataset.nivel === '2' && window.__juego.modo === 'multijugador' && window.__juego.fase === 'cuenta' && window.__juego.camaras === 4 && window.__juego.cuadrantes === 4", { texto: 'nivel 2 multijugador con 4 cámaras y 4 cuadrantes', timeout: 12000 });
    await host.hasta("document.querySelectorAll('#cuadrantes .cuadrante-hud').length === 4 && getComputedStyle(document.getElementById('cuadrantes')).display === 'block'", { texto: 'cuadrantes del nivel 2 visibles' });
    await host.hasta("window.__juego.fase === 'carrera' && window.__juego.tiempo > 0.2", { texto: 'carrera del nivel 2 en multijugador', timeout: 8000 });
    for (const [i, ph] of activos.entries()) {
      await ph.hasta(`getComputedStyle(document.getElementById('juego')).display !== 'none' && document.getElementById('juego-nombre').textContent === ${JSON.stringify(['Ana', 'Beto', 'Caro', 'Dani2'][i])}`, { texto: `móvil ${i + 1} en el nivel 2` });
    }
    await host.captura(join(capturas, '06-nivel2-multijugador.png'));

    // ---------- 9. Regresión del modo individual ----------
    paso('Comprobando que el modo individual sigue funcionando con el servidor levantado');
    const navSolo = await navegar();
    const solo = await abrir(navSolo, { ancho: 1024, alto: 680 });
    await solo.navegar(`${base}/?auto=1&t=1`);
    await solo.hasta("document.body.classList.contains('listo') && window.__juego.fase === 'carrera' && window.__juego.modo === 'individual'", { texto: 'modo individual con auto' });
    assert.equal(await solo.evaluar('window.__juego.camaras'), 1);
    assert.equal(await solo.evaluar('window.__juego.cuadrantes'), 0);
    assert.equal(await solo.evaluar("document.getElementById('multijugador').hidden"), false);

    // ---------- 9b. Un solo móvil conectado también puede jugar ----------
    paso('Un solo móvil conectado inicia carrera contra 7 IA');
    const navU = await navegar();
    const hostU = await abrir(navU, { ancho: 1280, alto: 720 });
    await hostU.navegar(`${base}/?tramo=7&sala=uno`);
    await hostU.hasta("document.body.classList.contains('listo') && document.getElementById('multijugador').hidden === false", { texto: 'anfitrión de la sala uno listo' });
    await pulsar(hostU, '#multijugador');
    await hostU.hasta("document.body.classList.contains('en-lobby') && document.getElementById('iniciar-multi').disabled === true", { texto: 'lobby sin jugadores: iniciar deshabilitado' });
    const navP = await navegar();
    const phU = await abrir(navP, { ancho: 390, alto: 844, movil: true, touch: true, escala: 2 });
    await phU.navegar(`${base}/mando.html?sala=uno`);
    await phU.hasta("document.querySelectorAll('#personajes .personaje').length === 4", { texto: 'formulario móvil de la sala uno' });
    await escribir(phU, '#nombre', 'Solo');
    await pulsar(phU, '#personajes button[data-v="lumo"]');
    await pulsar(phU, '#entrar');
    await phU.hasta("getComputedStyle(document.getElementById('sala')).display !== 'none'", { texto: 'Solo dentro de la sala' });
    await hostU.hasta("document.querySelectorAll('#sala-jugadores .jugador-sala').length === 1 && document.getElementById('iniciar-multi').disabled === false", { texto: 'con 1 jugador se habilita Iniciar carrera' });
    const urlU = await hostU.evaluar("document.getElementById('lobby-url').textContent");
    assert.match(urlU, /\/mando\.html\?sala=uno$/);
    assert.equal(await leerQR(hostU), urlU);
    await pulsar(hostU, '#iniciar-multi');
    await hostU.hasta("window.__juego.modo === 'multijugador' && window.__juego.fase === 'cuenta' && window.__juego.camaras === 1 && window.__juego.cuadrantes === 1", { texto: 'carrera con 1 humano, 1 cámara y 1 cuadrante', timeout: 8000 });
    const unico = await hostU.evaluar(`(() => {
      const c = window.__juego.corredores;
      const r = document.querySelector('#cuadrantes .cuadrante-hud').getBoundingClientRect();
      return {
        humanos: c.filter((x) => x.humano).length, ia: c.filter((x) => x.ia).length,
        nombre: c[0].nombre, personaje: c[0].personaje, rect: [r.x, r.y, r.width, r.height],
        etiqueta: document.querySelector('#cuadrantes .cuadrante-hud b').textContent,
      };
    })()`);
    assert.equal(unico.humanos, 1);
    assert.equal(unico.ia, 7);
    assert.equal(unico.nombre, 'Solo');
    assert.equal(unico.personaje, 'lumo');
    assert.equal(unico.etiqueta, 'Solo');
    assert.deepEqual(unico.rect, [0, 0, 1280, 720], 'con 1 jugador el cuadrante ocupa toda la pantalla');
    await hostU.hasta("window.__juego.fase === 'carrera' && window.__juego.tiempo > 0.2", { texto: 'carrera de 1 jugador en marcha', timeout: 8000 });
    await phU.hasta("getComputedStyle(document.getElementById('juego')).display !== 'none' && document.getElementById('juego-nombre').textContent === 'Solo' && !document.getElementById('saltar').classList.contains('inactivo')", { texto: 'móvil de Solo en pantalla de juego' });
    await agarrarJoystick(phU, 0, -0.45);
    await hostU.hasta("window.__juego.entradas[0]?.jy < -0.2", { texto: 'el mando de Solo llega al anfitrión', timeout: 6000 });
    await hostU.hasta("window.__juego.fase === 'resultados'", { texto: 'resultados de la carrera de 1 humano', timeout: 20000 });
    await soltarJoystick(phU);
    const resU = await hostU.evaluar(`(() => ({
      filas: document.querySelectorAll('#filas tr').length,
      humano: [...document.querySelectorAll('#filas tr.yo')].map((tr) => tr.textContent).join(' | '),
      tiempo: window.__juego.corredores[0].tiempo,
    }))()`);
    assert.equal(resU.filas, 8);
    assert.match(resU.humano, /Solo/);
    assert.ok(resU.tiempo > 0);
    await phU.hasta("/Puesto \\d+º · \\d:\\d\\d\\.\\d/.test(document.getElementById('juego-aviso').textContent)", { texto: 'resultado en el móvil de Solo' });
    await hostU.captura(join(capturas, '05-un-jugador.png'));

    // ---------- 9c. Mando en horizontal y pantallas bajas ----------
    paso('Comprobando el mando en horizontal (844x390) y en una pantalla muy baja (568x320)');
    const navL = await navegar();
    const phL = await abrir(navL, { ancho: 844, alto: 390, movil: true, touch: true, escala: 2 });
    await phL.navegar(`${base}/mando.html?sala=patatrote`);
    await phL.hasta("document.querySelectorAll('#personajes .personaje').length === 4", { texto: 'mando en horizontal' });
    const rectEntrar = await phL.rect('#entrar');
    assert.ok(rectEntrar.top >= 0 && rectEntrar.top + rectEntrar.h <= 390 + 1, `botón Entrar visible en horizontal: ${JSON.stringify(rectEntrar)}`);
    assert.equal(await phL.evaluar("getComputedStyle(document.getElementById('entrada')).touchAction"), 'pan-y');
    await phL.send('Emulation.setDeviceMetricsOverride', { width: 568, height: 320, deviceScaleFactor: 2, mobile: true });
    await esperar(150);
    const chico = await phL.evaluar(`(() => {
      const sc = document.getElementById('entrada'), b = document.getElementById('entrar');
      b.scrollIntoView({ block: 'center' });
      const r = b.getBoundingClientRect();
      return { scrollH: sc.scrollHeight, clientH: sc.clientHeight, top: r.top, bottom: r.bottom, vh: innerHeight };
    })()`);
    assert.ok(chico.scrollH > chico.clientH && chico.top >= 0 && chico.bottom <= chico.vh + 1, `Entrar alcanzable con scroll en pantalla baja: ${JSON.stringify(chico)}`);
    await phL.captura(join(capturas, '07-mando-horizontal.png'));

    // ---------- 10. Errores de consola/excepciones ----------
    const errores = [];
    for (const p of paginas) if (!p.cerrada) for (const e of p.errores) errores.push(e);
    const unicos = [...new Set(errores)].filter((e) => !/Target closed|Página cerrada|ERR_ABORTED/.test(e));
    assert.deepEqual(unicos, [], 'Sin errores de consola ni excepciones en las páginas');

    console.log(`\n✅ E2E multijugador OK · capturas en: ${capturas}`);
  } finally {
    for (const p of paginas) { try { await p.cerrar(); } catch { /* ya cerrada */ } }
    for (const n of naves) { try { await n.cerrar(); } catch { /* nada */ } }
    await cerrar();
  }
}

main().catch((e) => { console.error('\n❌ E2E falló:', e); process.exit(1); });
