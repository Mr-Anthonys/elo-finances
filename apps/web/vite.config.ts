import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // Só variáveis VITE_* chegam ao bundle — e TODAS são públicas.
  envPrefix: 'VITE_',
  build: { sourcemap: false, target: 'es2022' },
});
