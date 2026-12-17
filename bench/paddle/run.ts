// Banco de la prueba de PaddleOCR. Uso: npx tsx bench/paddle/run.ts [--engine node|wasm] [--threads N] [--runs N] [imagen]
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { CaptureReader } from '../../src/core/fichas/captureReader';
import type { FichaReading } from '../../src/core/fichas/fichaReading';
import { Composite, CompositePiece } from '../../src/core/ocr/composite';
import { Box } from '../../src/core/ocr/ocrPage';
import { ImagePreparation } from '../../src/core/ocr/textRecognizer';
import { resizeBilinear } from '../../src/ocr/paddle/images';
import { PaddleRecognizer, type ModelRun, type PaddleModel } from '../../src/ocr/paddle/paddleRecognizer';
import { parseCharacterDict } from '../../src/ocr/paddle/postprocess';
import { loadRgba } from '../nodeOcr';

const root = resolve(import.meta.dirname, '..', '..');
const models: Record<PaddleModel, string> = {
  detector: join(root, 'bench/models/PP-OCRv5_mobile_det_onnx/inference.onnx'),
  recognizer: join(root, 'bench/models/latin_PP-OCRv5_mobile_rec_onnx/inference.onnx'),
};
const example = join(root, 'bench/corpus/ficha-ejemplo.png');

async function sessionFactory(engine: string, threads: number): Promise<(model: PaddleModel) => Promise<ModelRun>> {
  const ort = engine === 'wasm' ? await import('onnxruntime-web') : await import('onnxruntime-node');
  if (engine === 'wasm') {
    ort.env.wasm.numThreads = threads;
  }

  return async (model) => {
    const session = await ort.InferenceSession.create(readFileSync(models[model]), {
      executionProviders: [engine === 'wasm' ? 'wasm' : 'cpu'],
      logSeverityLevel: 3,
      ...(engine === 'node' ? { intraOpNumThreads: threads } : {}),
    });
    const [input] = session.inputNames;
    const [output] = session.outputNames;
    return async (data, dims) => {
      const start = performance.now();
      const result = await session.run({ [input!]: new ort.Tensor('float32', data, dims) });
      modelMs[model] += performance.now() - start;
      const tensor = result[output!]!;
      return { data: tensor.data as Float32Array, dims: tensor.dims };
    };
  };
}

/** Tiempo dentro de cada modelo, para separarlo del de preparar y posprocesar. */
export const modelMs: Record<PaddleModel, number> = { detector: 0, recognizer: 0 };

export async function createPaddle(engine = 'node', threads = 1): Promise<PaddleRecognizer> {
  const yml = readFileSync(join(root, 'bench/models/latin_PP-OCRv5_mobile_rec_onnx/inference.yml'), 'utf8');
  return new PaddleRecognizer({
    createSession: await sessionFactory(engine, threads),
    resize: resizeBilinear,
    characters: parseCharacterDict(yml),
  });
}

export function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = sorted.length >> 1;
  return sorted.length % 2 === 1 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
}

async function timed<T>(work: () => Promise<T>): Promise<[T, number]> {
  const start = performance.now();
  const result = await work();
  return [result, performance.now() - start];
}

async function main(): Promise<void> {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      engine: { type: 'string', default: 'node' },
      threads: { type: 'string', default: '1' },
      runs: { type: 'string', default: '5' },
    },
  });
  const threads = Number(values.threads);
  const runs = Number(values.runs);
  const [paddle, loadMs] = await timed(() => createPaddle(values.engine, threads));
  const image = await loadRgba(positionals[0] ?? example);
  console.log(`motor ${values.engine}, hilos ${threads}, imagen ${image.width}x${image.height}`);

  const [firstPage, firstMs] = await timed(() => paddle.recognize(image, ImagePreparation.HighContrast));
  console.log(`carga ${loadMs.toFixed(0)} ms; primera lectura (abre las sesiones) ${firstMs.toFixed(0)} ms`);

  for (const preparation of [ImagePreparation.HighContrast, ImagePreparation.Original]) {
    const page = preparation === ImagePreparation.HighContrast ? firstPage : await paddle.recognize(image, preparation);
    console.log(`\n${preparation}: ${page.words.length} palabras`);
    for (const w of [...page.words].sort((a, b) => a.bounds.y - b.bounds.y || a.bounds.x - b.bounds.x)) {
      const b = w.bounds;
      console.log(
        `  ${JSON.stringify(w.text).padEnd(26)} x=${b.x.toFixed(0)} y=${b.y.toFixed(0)} w=${b.width.toFixed(0)} h=${b.height.toFixed(0)} conf=${w.confidence?.toFixed(1)}`,
      );
    }
  }

  const pageMs: number[] = [];
  modelMs.detector = modelMs.recognizer = 0;
  for (let i = 0; i < runs; i++) {
    pageMs.push((await timed(() => paddle.recognize(image, ImagePreparation.HighContrast)))[1]);
  }

  console.log(`\nrecognize(HighContrast): mediana ${median(pageMs).toFixed(0)} ms de ${runs} (${pageMs.map((m) => m.toFixed(0)).join(', ')})`);
  console.log(`  de media, detector ${(modelMs.detector / runs).toFixed(0)} ms y reconocedor ${(modelMs.recognizer / runs).toFixed(0)} ms`);

  // El caso de OcrEngineTests.Reads_a_lone_digit_glued_to_its_label_in_the_composite (la fila de BOLO).
  const composite = new Composite(
    [
      new CompositePiece(new Box(434, 368, 130, 18), new Box(13, 13, 130, 18)),
      new CompositePiece(new Box(1033, 368, 43, 18), new Box(148, 13, 43, 18), true),
    ],
    204,
    44,
  );
  const [stitched, stitchedMs] = await timed(() => paddle.recognizeComposite(image, composite));
  console.log(`\nrecognizeComposite (${stitchedMs.toFixed(0)} ms): ${stitched.words.map((w) => `${JSON.stringify(w.text)} x=${w.bounds.x.toFixed(0)}`).join('; ')}`);

  // Las relecturas que hace CaptureReader: el código en su recuadro y los números con un aviso.
  for (const word of firstPage.words.filter((w) => w.text.startsWith('#') || /^[0-9oO]$/.test(w.text))) {
    const b = word.bounds;
    const area = new Box(b.x - b.height * 0.3, b.y - b.height * 0.3, b.width + b.height * 0.6, b.height * 1.6);
    const alphabet = word.text.startsWith('#') ? '#ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789' : '0123456789';
    const [line, ms] = await timed(() => paddle.recognizeLine(image, area, alphabet));
    console.log(`recognizeLine en x=${b.x.toFixed(0)} y=${b.y.toFixed(0)} (${ms.toFixed(0)} ms): ${JSON.stringify(line.text)} ${line.confidence.toFixed(1)}`);
  }

  const reader = new CaptureReader(paddle);
  let reading: FichaReading = await reader.read(image);
  const readMs: number[] = [];
  for (let i = 0; i < runs; i++) {
    let ms: number;
    [reading, ms] = await timed(() => reader.read(image));
    readMs.push(ms);
  }

  console.log(`CaptureReader.read: mediana ${median(readMs).toFixed(0)} ms de ${runs} (${readMs.map((m) => m.toFixed(0)).join(', ')})`);
  console.log('ficha', JSON.stringify(reading.ficha));
  console.log('notas', JSON.stringify(reading.notes));
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) {
  await main();
}
