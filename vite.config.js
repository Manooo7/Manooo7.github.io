import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';

// Pages: the scroll world (/), the Bloch sphere (/bloch/), the circuit composer (/composer/), phase estimation (/qpe/),
// Trotterization (/trotter/), teleportation (/teleport/), superdense coding (/dense-coding/), VQE (/vqe/), and the
// private suggestions page (/review/), which only listed reviewers can use.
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
        teleport: resolve(import.meta.dirname, 'teleport/index.html'),
        denseCoding: resolve(import.meta.dirname, 'dense-coding/index.html'),
        vqe: resolve(import.meta.dirname, 'vqe/index.html'),
        review: resolve(import.meta.dirname, 'review/index.html'), // private: not linked, not indexed
      },
    },
  },
  server: { port: 5173, strictPort: true },
});
