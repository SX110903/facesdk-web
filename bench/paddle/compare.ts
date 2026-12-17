// Paddle frente a Tesseract con CaptureReader sobre el corpus de bench/corpus/out: la ficha de
// ejemplo y las primeras N fichas en cada variante (png, small = 0,75x, large = 1,5x, jpeg = calidad
// 60, frame = recortada de la pantalla con su área conocida).
// Uso: npx tsx bench/paddle/compare.ts [--engine node|wasm] [--threads N] [--fichas N] [--skip-tesseract]
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { CaptureReader } from '../../src/core/fichas/captureReader';
import { Ficha, FichaFields, type FichaField, type FichaInit } from '../../src/core/fichas/ficha';
import { Box } from '../../src/core/ocr/ocrPage';
import type { RgbaImage } from '../../src/core/ocr/rgbaImage';
import type { TextRecognizer } from '../../src/core/ocr/textRecognizer';
import { areaOf, crop } from '../../src/ocr/paddle/images';
import { createNodeRecognizer, loadRgba } from '../nodeOcr';
import { createPaddle, median } from './run';

const root = join(import.meta.dirname, '..', '..');
const corpus = join(root, 'bench/corpus/out');
const { values } = parseArgs({
  options: {
    engine: { type: 'string', default: 'node' },
    threads: { type: 'string', default: '1' },
    fichas: { type: 'string', default: '10' },
    'skip-tesseract': { type: 'boolean', default: false },
  },
});

interface Entry {
  readonly file: string;
  readonly variant: string;
  readonly ficha: string;
  readonly truth: FichaInit;
  readonly area?: readonly [number, number, number, number];
}

interface Case {
  readonly name: string;
  readonly variant: string;
  readonly image: RgbaImage;
  readonly truth: Ficha;
}

async function loadCases(count: number): Promise<Case[]> {
  const { entries } = JSON.parse(readFileSync(join(corpus, 'truth.json'), 'utf8')) as { entries: Entry[] };
  const wanted = (ficha: string) => ficha === 'ficha-ejemplo' || Number(ficha) <= count;
  const cases: Case[] = [];
  for (const entry of entries.filter((e) => wanted(e.ficha))) {
    let image = await loadRgba(join(corpus, entry.file));
    if (entry.area) {
      // Como si locateFicha la hubiera encontrado sin error: aquí se mide el OCR, no la localización.
      image = crop(image, areaOf(new Box(...entry.area), image));
    }

    cases.push({ name: entry.file, variant: entry.variant, image, truth: new Ficha(entry.truth) });
  }

  return cases;
}

async function evaluate(engine: string, recognizer: TextRecognizer, cases: readonly Case[]): Promise<void> {
  const reader = new CaptureReader(recognizer);
  await reader.read(cases[0]!.image);
  const wrongByField = new Map<FichaField, number>(FichaFields.all.map((f) => [f, 0]));
  const allMs: number[] = [];

  for (const variant of [...new Set(cases.map((c) => c.variant))]) {
    let right = 0;
    let total = 0;
    let silent = 0;
    let needless = 0;
    const ms: number[] = [];
    const misses: string[] = [];

    for (const c of cases.filter((c) => c.variant === variant)) {
      const start = performance.now();
      const reading = await reader.read(c.image);
      ms.push(performance.now() - start);

      for (const field of FichaFields.all) {
        const ok = reading.ficha[field] === c.truth[field];
        const flagged = reading.fieldsToReview.includes(field);
        total++;
        right += ok ? 1 : 0;
        needless += ok && flagged ? 1 : 0;
        if (!ok) {
          silent += flagged ? 0 : 1;
          wrongByField.set(field, wrongByField.get(field)! + 1);
          misses.push(`${c.name}: ${field} ${JSON.stringify(reading.ficha[field])} en vez de ${JSON.stringify(c.truth[field])}${flagged ? '' : ' SIN MARCAR'}`);
        }
      }

      if (reading.ficha.photoLoaded !== c.truth.photoLoaded) {
        misses.push(`${c.name}: photoLoaded ${reading.ficha.photoLoaded}`);
      }
    }

    allMs.push(...ms);
    console.log(
      `${engine.padEnd(18)} ${variant.padEnd(6)} ${String(ms.length).padStart(2)} fichas: campos ${right}/${total} ` +
        `(${((100 * right) / total).toFixed(1)} %), sin marcar ${silent}, avisos de más ${needless}, mediana ${median(ms).toFixed(0)} ms, máx ${Math.max(...ms).toFixed(0)} ms`,
    );
    for (const miss of misses) {
      console.log(`      ${miss}`);
    }
  }

  const perField = FichaFields.all.map((f) => `${f} ${cases.length - wrongByField.get(f)!}/${cases.length}`).join(', ');
  console.log(`${engine.padEnd(18)} por campo: ${perField}; mediana total ${median(allMs).toFixed(0)} ms\n`);
}

if (!existsSync(join(corpus, 'truth.json'))) {
  throw new Error('Falta el corpus: npx tsx bench/corpus/generate.ts');
}

const cases = await loadCases(Number(values.fichas));
console.log(`${cases.length} lecturas\n`);

const threads = Number(values.threads);
await evaluate(`Paddle ${values.engine} x${threads}`, await createPaddle(values.engine, threads), cases);

if (!values['skip-tesseract']) {
  const tesseract = createNodeRecognizer();
  await evaluate('Tesseract', tesseract, cases);
  await tesseract.terminate();
}
