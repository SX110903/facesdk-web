// Copia a public/ocr ONNX Runtime para servirlo desde la propia web: el módulo, el que arranca
// los hilos y el wasm. Se sirven tal cual, sin pasar por Vite, porque los hilos se cargan a sí mismos.
import { cpSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const dist = join(root, 'node_modules', 'onnxruntime-web', 'dist');
const target = join(root, 'public', 'ocr');
mkdirSync(target, { recursive: true });

for (const file of ['ort.wasm.min.mjs', 'ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.wasm']) {
  cpSync(join(dist, file), join(target, file));
}
