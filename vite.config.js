import { defineConfig } from 'vite';
import { resolve } from 'node:path';

// Dos páginas: el juego (index.html) y el visor de personajes (visor.html).
export default defineConfig({
  build: {
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      input: {
        juego: resolve(import.meta.dirname, 'index.html'),
        visor: resolve(import.meta.dirname, 'visor.html'),
      },
    },
  },
});
