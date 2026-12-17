// La lectura entera con PaddleOCR de verdad, en Node y por el mismo camino que el worker de la
// página (readFicha: buscar la ficha, recortarla y leerla). Tarda, así que solo corre con TAI_BENCH=1:
//   TAI_BENCH=1 npx vitest run bench/smoke.test.ts
// Con el corpus generado (npx tsx bench/corpus/generate.ts) lee también todas sus capturas.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { CaptureReader } from '../src/core/fichas/captureReader';
import { Ficha, FichaField } from '../src/core/fichas/ficha';
import { Box } from '../src/core/ocr/ocrPage';
import type { RgbaImage } from '../src/core/ocr/rgbaImage';
import { FacePhoto } from '../src/documents/facePhoto';
import { cropImage } from '../src/ocr/raster';
import { readFicha } from '../src/ocr/readFicha';
import type { CorpusEntry } from './corpus/generate';
import { createNodeRecognizer, loadRgba, repositoryRoot } from './nodeOcr';

const corpus = join(repositoryRoot, 'bench', 'corpus', 'out');
const fields = Object.values(FichaField);

interface Tally {
  whole: number;
  right: number;
  /** Campos mal y sin marcar, y de ellos los que dicen si la foto cargó, que nunca se marca. */
  silent: number;
  photo: number;
  flagged: number;
  extra: number;
  times: number[];
}

describe.runIf(process.env['TAI_BENCH'] === '1')('reading with PaddleOCR', () => {
  let reader: CaptureReader;
  beforeAll(async () => {
    reader = new CaptureReader(await createNodeRecognizer());
  });

  it('reads the example ficha', async () => {
    const capture = await loadRgba(join(repositoryRoot, 'bench', 'corpus', 'ficha-ejemplo.png'));

    const { ficha } = (await readFicha(capture, reader)).reading;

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
      await readFicha(capture, reader);
      times.push(performance.now() - started);
    }

    console.log(`ficha-ejemplo: mediana ${median(times).toFixed(0)} ms (${times.map((t) => t.toFixed(0)).join(', ')})`);
  });

  it.runIf(existsSync(join(corpus, 'truth.json')))('reads the corpus', { timeout: 900_000 }, async () => {
    const { entries } = JSON.parse(readFileSync(join(corpus, 'truth.json'), 'utf8')) as { entries: CorpusEntry[] };
    const results = new Map<string, Tally>();
    const wrong: string[] = [];
    const alarms = new Map<string, number>();
    const misplaced: string[] = [];

    for (const entry of entries) {
      const capture = await loadRgba(join(corpus, entry.file));
      const started = performance.now();
      const { area, reading } = await readFicha(capture, reader);
      const elapsed = performance.now() - started;
      const { ficha } = reading;

      if (entry.area !== undefined) {
        const [x, y, width, height] = entry.area;
        const edges = area === null ? [] : [area.x - x, area.y - y, area.right - x - width, area.bottom - y - height];
        if (area === null || Math.max(...edges.map(Math.abs)) > 4) {
          const found = area === null ? 'no encuentra la ficha' : `la ficha sale en ${boxText(area)}`;
          misplaced.push(`${entry.file}: ${found}, que está en ${entry.area.join(', ')}`);
        }
      }

      // Una foto estimada muy grande acababa recortando la barra amarilla en vez de la cara. Cuenta
      // el recorte que va al informe, hecho como en la página: de la ficha recortada.
      if (entry.truth.photoLoaded) {
        const [x, y, side] = entry.photo;
        const source = area === null ? capture : cropImage(capture, area);
        const drawn = cropImage(source, new Box(x - (area?.x ?? 0), y - (area?.y ?? 0), side, side));
        const photo = reading.photo === null ? null : FacePhoto.crop(source, reading.photo);
        if (photo === null || !samePicture(photo, drawn)) {
          const estimate = reading.photo === null ? 'ninguna' : boxText(reading.photo);
          misplaced.push(`${entry.file}: foto estimada en ${estimate}, recorte de ${photo?.width}x${photo?.height}`);
        }
      }

      const truth = new Ficha(entry.truth);
      const misread = fields.filter((field) => ficha[field] !== truth[field]);
      const silent = misread.filter((f) => !reading.fieldsToReview.includes(f));
      // Si la foto cargó o no, no se marca nunca: un error ahí es otro error sin aviso.
      const photoWrong = ficha.photoLoaded !== truth.photoLoaded;
      const tally = results.get(entry.variant) ?? { whole: 0, right: 0, silent: 0, photo: 0, flagged: 0, extra: 0, times: [] };
      tally.whole += misread.length === 0 && !photoWrong ? 1 : 0;
      tally.right += fields.length - misread.length;
      tally.silent += silent.length + (photoWrong ? 1 : 0);
      tally.photo += photoWrong ? 1 : 0;
      tally.flagged += reading.fieldsToReview.length;
      tally.extra += reading.fieldsToReview.filter((f) => !misread.includes(f)).length;
      tally.times.push(elapsed);
      results.set(entry.variant, tally);
      for (const note of reading.notes.filter((n) => n.field === null || !misread.includes(n.field))) {
        const key = `${note.field}: ${note.message}`;
        alarms.set(key, (alarms.get(key) ?? 0) + 1);
      }

      wrong.push(
        ...misread.map((f) => `${silent.includes(f) ? 'SIN AVISO ' : ''}${entry.file} ${f}: ${String(ficha[f])} y no ${String(truth[f])}`),
        ...(photoWrong ? [`SIN AVISO ${entry.file} photoLoaded: ${ficha.photoLoaded} y no ${truth.photoLoaded}`] : []),
      );
    }

    const all = [...results.values()];
    const total: Tally = {
      whole: sum(all, (t) => t.whole),
      right: sum(all, (t) => t.right),
      silent: sum(all, (t) => t.silent),
      photo: sum(all, (t) => t.photo),
      flagged: sum(all, (t) => t.flagged),
      extra: sum(all, (t) => t.extra),
      times: all.flatMap((t) => t.times),
    };
    const lines = [...results, ['total', total] as const].map(
      ([variant, { whole, right, silent, photo, flagged, extra, times }]) =>
        `${variant}: ${whole}/${times.length} fichas enteras, ${right}/${times.length * fields.length} campos, ` +
        `${silent} mal sin aviso${photo > 0 ? ` (${photo} en si hay foto)` : ''}, ${flagged} marcados (${extra} de más), ` +
        `mediana ${median(times).toFixed(0)} ms`,
    );
    console.log(lines.join('\n'));
    // La salida de las pruebas se pierde entre el resto; el informe queda junto al corpus.
    const report = [...lines, '', ...[...alarms].map(([key, n]) => `${n} avisos de más en ${key}`), '', ...wrong, '', ...misplaced];
    writeFileSync(join(corpus, 'informe.txt'), report.join('\n') + '\n');
    expect(misplaced).toEqual([]);
  });
});

function boxText(box: Box): string {
  return [box.x, box.y, box.width, box.height].map(Math.round).join(', ');
}

/** Si dos recortes son la misma foto: de la misma medida, con 3 px de margen, y casi los mismos píxeles. */
function samePicture(a: RgbaImage, b: RgbaImage): boolean {
  if (Math.abs(a.width - b.width) > 3 || Math.abs(a.height - b.height) > 3) {
    return false;
  }

  let difference = 0;
  const width = Math.min(a.width, b.width);
  const height = Math.min(a.height, b.height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      for (let c = 0; c < 3; c++) {
        difference += Math.abs(a.data[(y * a.width + x) * 4 + c]! - b.data[(y * b.width + x) * 4 + c]!);
      }
    }
  }

  return difference / (3 * width * height) < 12;
}

function sum(tallies: readonly Tally[], count: (tally: Tally) => number): number {
  return tallies.reduce((total, tally) => total + count(tally), 0);
}

function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)]!;
}
