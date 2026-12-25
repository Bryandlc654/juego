// Cliente CDP mínimo sin dependencias: lanza Edge/Chrome headless y maneja pestañas.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

export function rutaNavegador() {
  const candidatos = [
    process.env.NAVEGADOR,
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  ].filter(Boolean);
  for (const c of candidatos) if (existsSync(c)) return c;
  throw new Error('No se encontró Edge ni Chrome. Define NAVEGADOR=/ruta/al/navegador');
}

export async function lanzarNavegador() {
  const exe = rutaNavegador();
  const perfil = mkdtempSync(join(tmpdir(), 'patatrote-e2e-perfil-'));
  const proc = spawn(exe, [
    '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${perfil}`,
    '--no-first-run', '--no-default-browser-check', '--disable-extensions',
    '--disable-background-networking', '--disable-features=Translate,MediaRouter',
    '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows',
    '--disable-renderer-backgrounding', '--ignore-gpu-blocklist',
    // Por defecto usa la GPU real (ANGLE D3D11/OpenGL). E2E_SWIFTSHADER=1 fuerza render por software.
    ...(process.env.E2E_SWIFTSHADER ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--enable-gpu']),
    '--hide-scrollbars', 'about:blank',
  ], { stdio: 'ignore' });
  const archivoPuerto = join(perfil, 'DevToolsActivePort');
  let puerto = null;
  for (let i = 0; i < 150; i++) {
    if (existsSync(archivoPuerto)) {
      const primera = readFileSync(archivoPuerto, 'utf8').split(/\r?\n/)[0].trim();
      if (primera) { puerto = Number(primera); break; }
    }
    await esperar(100);
  }
  if (!puerto) { proc.kill(); throw new Error('El navegador no abrió el puerto de depuración'); }
  const base = `http://127.0.0.1:${puerto}`;
  const paginas = new Set();

  async function conectarPagina(info) {
    const ws = new WebSocket(info.webSocketDebuggerUrl);
    await new Promise((ok, mal) => { ws.onopen = ok; ws.onerror = () => mal(new Error('No se pudo conectar al WebSocket de la página')); });
    let siguienteId = 0;
    const pendientes = new Map();
    const errores = [];
    let cerrada = false;
    ws.onmessage = (ev) => {
      let m; try { m = JSON.parse(ev.data); } catch { return; }
      if (m.id && pendientes.has(m.id)) {
        const { ok, mal } = pendientes.get(m.id); pendientes.delete(m.id);
        if (m.error) mal(new Error(m.error.message || 'Error CDP')); else ok(m.result);
        return;
      }
      if (m.method === 'Runtime.exceptionThrown') {
        const d = m.params.exceptionDetails;
        errores.push('excepción: ' + (d.exception?.description || d.text || 'desconocida'));
      } else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
        errores.push('console.error: ' + m.params.args.map((a) => a.value ?? a.description ?? '').join(' '));
      } else if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') {
        errores.push('log: ' + m.params.entry.text);
      }
    };
    ws.onclose = () => { cerrada = true; for (const { mal } of pendientes.values()) mal(new Error('Página cerrada')); pendientes.clear(); };
    const send = (method, params = {}) => new Promise((ok, mal) => {
      if (cerrada) { mal(new Error('Página cerrada')); return; }
      const id = ++siguienteId; pendientes.set(id, { ok, mal });
      ws.send(JSON.stringify({ id, method, params }));
    });
    const evaluar = async (expresion) => {
      const r = await send('Runtime.evaluate', { expression: expresion, returnByValue: true, awaitPromise: true });
      if (r.exceptionDetails) {
        throw new Error('Fallo al evaluar: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
      }
      return r.result?.value;
    };
    const hasta = async (expresion, { timeout = 8000, intervalo = 50, texto = expresion } = {}) => {
      const t0 = Date.now();
      let ultimo;
      for (;;) {
        try { ultimo = await evaluar(expresion); } catch { ultimo = undefined; }
        if (ultimo) return ultimo;
        if (Date.now() - t0 > timeout) throw new Error(`Timeout esperando: ${texto}\n  errores: ${JSON.stringify(errores)}`);
        await esperar(intervalo);
      }
    };
    const navegar = async (url) => {
      await send('Page.enable');
      await send('Page.navigate', { url });
      await hasta(`document.readyState === 'complete' && location.href === ${JSON.stringify(url)}`, { timeout: 15000, texto: `cargar ${url}` });
    };
    const rect = async (selector) => evaluar(`(() => { const e = document.querySelector(${JSON.stringify(selector)}); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height, left: r.left, top: r.top }; })()`);
    const tocar = async (tipo, puntos) => send('Input.dispatchTouchEvent', { type: tipo, touchPoints: puntos });
    const toque = async (x, y) => {
      await tocar('touchStart', [{ x, y, id: 1 }]);
      await esperar(40);
      await tocar('touchEnd', []);
    };
    const captura = async (ruta) => {
      const { data } = await send('Page.captureScreenshot', { format: 'png' });
      writeFileSync(ruta, Buffer.from(data, 'base64'));
    };
    const cerrar = async () => {
      try { ws.close(); } catch { /* nada */ }
      paginas.delete(pag);
      try { await fetch(`${base}/json/close/${info.id}`); } catch { /* nada */ }
    };
    const pag = { targetId: info.id, ws, send, evaluar, hasta, navegar, rect, tocar, toque, captura, cerrar, errores, get cerrada() { return cerrada; } };
    paginas.add(pag);
    return pag;
  }

  async function nuevaPagina({ ancho = 1280, alto = 800, movil = false, touch = false, escala = 1 } = {}) {
    const r = await fetch(`${base}/json/new?${encodeURIComponent('about:blank')}`, { method: 'PUT' });
    if (!r.ok) throw new Error('No se pudo abrir una pestaña: HTTP ' + r.status);
    const info = await r.json();
    const pag = await conectarPagina(info);
    await pag.send('Page.enable');
    await pag.send('Runtime.enable');
    await pag.send('Log.enable');
    await pag.send('Emulation.setDeviceMetricsOverride', { width: ancho, height: alto, deviceScaleFactor: escala, mobile: movil });
    if (touch) await pag.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    try { await pag.send('Emulation.setFocusEmulationEnabled', { enabled: true }); } catch { /* no crítico */ }
    return pag;
  }

  const cerrar = async () => {
    for (const p of [...paginas]) { try { p.ws.close(); } catch { /* nada */ } }
    paginas.clear();
    proc.kill();
    await esperar(600);
    try { rmSync(perfil, { recursive: true, force: true, maxRetries: 5, retryDelay: 150 }); } catch { /* perfil temporal */ }
  };

  return { nuevaPagina, cerrar, base, exe };
}
