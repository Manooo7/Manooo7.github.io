import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';

// Three pages: the scroll world (/), the Bloch sphere tool (/bloch/) and the circuit composer (/composer/).
export default defineConfig({
  plugins: [react()],
  base: './',
  build: {
    rollupOptions: {
      input: {
        home: resolve(import.meta.dirname, 'index.html'),
        bloch: resolve(import.meta.dirname, 'bloch/index.html'),
        composer: resolve(import.meta.dirname, 'composer/index.html'),
        qpe: resolve(import.meta.dirname, 'qpe/index.html'),
        trotter: resolve(import.meta.dirname, 'trotter/index.html'),
      },
    },
  },
  server: { port: 5173, strictPort: true },
});
