import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// Las mismas que en Vercel: sin aislamiento entre orígenes ONNX Runtime solo usa un hilo.
const isolation = { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp' };

export default defineConfig({
  plugins: [react()],
  build: { target: 'es2022' },
  worker: { format: 'es' },
  server: { headers: isolation },
  preview: { headers: isolation },
  test: {
    include: ['src/**/*.test.{ts,tsx}', 'bench/**/*.test.ts'],
    environment: 'node',
  },
});
