import { defineConfig } from 'vite';
import { resolve } from 'node:path';
import { crearApi } from './servidor/servidor.mjs';

// En desarrollo (`npm run dev`) la API multijugador vive en el mismo puerto que Vite,
// así los móviles pueden entrar por la IP de red del equipo sin levantar otro servidor.
function multijugadorDev() {
  let api = null;
  return {
    name: 'patatrote-multijugador-dev',
    configureServer(server) {
      api = crearApi();
      server.middlewares.use((req, res, next) => {
        const ruta = (req.url || '').split('?')[0];
        if (!ruta.startsWith('/api/')) return next();
        let url;
        try { url = new URL(req.url, 'http://local'); } catch { next(); return; }
        Promise.resolve(api.atender(req, res, url)).catch((e) => {
          console.error(e);
          if (!res.headersSent) {
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(JSON.stringify({ error: 'Error interno' }));
          }
        });
      });
      server.httpServer?.once('close', () => { api?.cerrar(); api = null; });
    },
  };
}

// Tres páginas: el juego/anfitrión (index.html), el visor (visor.html) y el mando móvil (mando.html).
export default defineConfig({
  plugins: [multijugadorDev()],
  server: { host: true }, // escucha en la red local para que entren los móviles por Wi-Fi
  build: {
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      input: {
        juego: resolve(import.meta.dirname, 'index.html'),
        visor: resolve(import.meta.dirname, 'visor.html'),
        mando: resolve(import.meta.dirname, 'mando.html'),
      },
    },
  },
});
