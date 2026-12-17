// La lectura entera con Tesseract de verdad, en Node. Tarda, así que solo corre con TAI_BENCH=1:
//   TAI_BENCH=1 npx vitest run bench/smoke.test.ts
// Con el corpus generado (npx tsx bench/corpus/generate.ts) lee también unas cuantas fichas suyas.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { CaptureReader } from '../src/core/fichas/captureReader';
import { Ficha, FichaField } from '../src/core/fichas/ficha';
import { cropImage } from '../src/ocr/raster';
import { locateFicha } from '../src/ocr/locateFicha';
import type { CorpusEntry } from './corpus/generate';
import { createNodeRecognizer, loadRgba, repositoryRoot } from './nodeOcr';

const corpus = join(repositoryRoot, 'bench', 'corpus', 'out');
const fields = Object.values(FichaField);

describe.runIf(process.env['TAI_BENCH'] === '1')('reading with Tesseract', () => {
  const recognizer = createNodeRecognizer();
  const reader = new CaptureReader(recognizer);
  afterAll(() => recognizer.terminate());

  it('reads the example ficha', async () => {
    const capture = await loadRgba(join(repositoryRoot, 'bench', 'corpus', 'ficha-ejemplo.png'));

    const { ficha } = await reader.read(capture);

    expect(ficha.name).toBe('Dario Fuentes');
    expect(ficha.code).toBe('#PLMX');
    expect(ficha.sex).toBe('male');
    expect(ficha.age).toBe(21);
    expect(ficha.ethnicity).toBe('Caucásica');
    expect(ficha.residence).toBe('Adams');
    expect(ficha.activeByC).toBe(0);
    expect(ficha.bolos).toBe(0);
    expect(ficha.arrests).toBe(6);

    const times: number[] = [];
    for (let i = 0; i < 5; i++) {
      const started = performance.now();
      await reader.read(capture);
      times.push(performance.now() - started);
    }

    console.log(`ficha-ejemplo: mediana ${median(times).toFixed(0)} ms (${times.map((t) => t.toFixed(0)).join(', ')})`);
  });

  it.runIf(existsSync(join(corpus, 'truth.json')))('reads the corpus', { timeout: 600_000 }, async () => {
    const { entries } = JSON.parse(readFileSync(join(corpus, 'truth.json'), 'utf8')) as { entries: CorpusEntry[] };
    const results = new Map<string, { read: number; fields: number; silent: number; extra: number; times: number[] }>();
    const wrong: string[] = [];
    const alarms = new Map<string, number>();

    for (const entry of entries) {
      let capture = await loadRgba(join(corpus, entry.file));
      const started = performance.now();
      if (entry.variant === 'frame') {
        const area = locateFicha(capture);
        expect(area, entry.file).not.toBeNull();
        const [x, y, width, height] = entry.area!;
        const edges = [area!.x - x, area!.y - y, area!.right - x - width, area!.bottom - y - height];
        expect(Math.max(...edges.map(Math.abs)), `${entry.file}: ${edges.join(', ')}`).toBeLessThanOrEqual(4);
        capture = cropImage(capture, area!);
      }

      const reading = await reader.read(capture);
      const { ficha } = reading;
      const elapsed = performance.now() - started;
      const truth = new Ficha(entry.truth);
      const misread = fields.filter((field) => ficha[field] !== truth[field]);
      if (ficha.photoLoaded !== truth.photoLoaded) {
        misread.push('photoLoaded' as FichaField);
      }

      const silent = misread.filter((f) => !reading.fieldsToReview.includes(f));
      const result = results.get(entry.variant) ?? { read: 0, fields: 0, silent: 0, extra: 0, times: [] };
      result.silent += silent.length;
      result.extra += reading.fieldsToReview.filter((f) => !misread.includes(f)).length;
      for (const note of reading.notes.filter((n) => n.field === null || !misread.includes(n.field))) {
        const key = `${note.field}: ${note.message}`;
        alarms.set(key, (alarms.get(key) ?? 0) + 1);
      }
      result.read += misread.length === 0 ? 1 : 0;
      result.fields += fields.length - misread.length;
      result.times.push(elapsed);
      results.set(entry.variant, result);
      wrong.push(
        ...misread.map(
          (f) =>
            `${silent.includes(f) ? 'SIN AVISO ' : ''}${entry.file} ${f}: ${String(ficha[f as keyof Ficha])} y no ${String(truth[f as keyof Ficha])}`,
        ),
      );
    }

    const lines = [...results].map(
      ([variant, { read, fields: right, silent, extra, times }]) =>
        `${variant}: ${read}/${times.length} fichas enteras, ${right}/${times.length * fields.length} campos, ` +
        `${silent} mal sin aviso, ${extra} avisos de más, mediana ${median(times).toFixed(0)} ms`,
    );
    // La salida de las pruebas se pierde entre el resto; el informe queda junto al corpus.
    writeFileSync(join(corpus, 'informe.txt'), [...lines, '', ...[...alarms].map(([key, n]) => `${n} avisos de más en ${key}`), '', ...wrong].join('\n') + '\n');
  });
});

function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)]!;
}
