// Copia a public/ocr el worker y el núcleo WASM de tesseract.js para servirlos desde la propia web.
import { cpSync, mkdirSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const target = join(import.meta.dirname, '..', 'public', 'ocr');
mkdirSync(target, { recursive: true });

const tesseract = dirname(require.resolve('tesseract.js/package.json'));
cpSync(join(tesseract, 'dist', 'worker.min.js'), join(target, 'worker.min.js'));

const core = dirname(require.resolve('tesseract.js-core/package.json'));
for (const file of readdirSync(core).filter((f) => /^tesseract-core.*lstm\.(js|wasm|wasm\.js)$/.test(f))) {
  cpSync(join(core, file), join(target, file));
}
