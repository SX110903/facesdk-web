/// <reference lib="webworker" />
// El OCR fuera del hilo de la página: localiza la ficha, la recorta y la lee con PaddleOCR sobre
// ONNX Runtime. ONNX Runtime se carga tal cual desde /ocr/ para que sus hilos lo encuentren.
import type * as Ort from 'onnxruntime-web';
import { CaptureReader } from '../../core/fichas/captureReader';
import { RgbaImage } from '../../core/ocr/rgbaImage';
import { readFicha } from '../readFicha';
import { resizeBilinear } from './images';
import { PaddleRecognizer, type ModelRun, type PaddleModel } from './paddleRecognizer';
import { parseCharacterDict } from './postprocess';
import type { OcrReply, OcrRequest } from './protocol';

declare const self: DedicatedWorkerGlobalScope;

const base = import.meta.env.BASE_URL;
const modelFiles: Record<PaddleModel, { file: string; bytes: number }> = {
  detector: { file: 'det.onnx', bytes: 4_826_518 },
  recognizer: { file: 'rec.onnx', bytes: 8_042_023 },
};

// ONNX Runtime optimiza el grafo de cada modelo al abrirlo. Con un hilo, eso retrasaba entre 50 y
// 140 ms el lector listo y no leía ni más rápido ni distinto. Con cuatro hilos en Chrome está sin
// medir: si así leyera más lento, 'basic' aún ahorra unos 25 ms.
const GraphOptimization: Ort.InferenceSession.SessionOptions['graphOptimizationLevel'] = 'disabled';

let reader: Promise<CaptureReader> | null = null;
const running = new Map<number, AbortController>();
const loaded: Record<PaddleModel, number> = { detector: 0, recognizer: 0 };

function post(reply: OcrReply): void {
  self.postMessage(reply);
}

function getReader(): Promise<CaptureReader> {
  reader ??= open().catch((error: unknown) => {
    reader = null;
    throw error;
  });
  return reader;
}

async function open(): Promise<CaptureReader> {
  const ort = (await import(/* @vite-ignore */ `${base}ocr/ort.wasm.min.mjs`)) as typeof Ort;
  ort.env.wasm.wasmPaths = `${base}ocr/`;
  // Sin aislamiento entre orígenes no hay SharedArrayBuffer y ONNX Runtime solo puede usar un hilo.
  ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 1) : 1;
  ort.env.logLevel = 'error';

  const yml = await (await fetchOk(`${base}paddle/rec.yml`)).text();
  const createSession = async (model: PaddleModel): Promise<ModelRun> => {
    // logSeverityLevel 3: sin los avisos de inicializadores sin usar que trae la conversión de los modelos.
    const session = await ort.InferenceSession.create(await download(model), {
      executionProviders: ['wasm'],
      logSeverityLevel: 3,
      graphOptimizationLevel: GraphOptimization,
    });
    const [input] = session.inputNames;
    const [output] = session.outputNames;
    return async (data, dims) => {
      const result = await session.run({ [input!]: new ort.Tensor('float32', data, dims) });
      const tensor = result[output!]!;
      return { data: tensor.data as Float32Array, dims: tensor.dims };
    };
  };

  const recognizer = new PaddleRecognizer({ createSession, resize: resizeBilinear, characters: parseCharacterDict(yml) });
  await recognizer.warmUp();
  return new CaptureReader(recognizer);
}

/** Baja un modelo contando lo que llega, para que la página enseñe cuánto falta la primera vez. */
async function download(model: PaddleModel): Promise<Uint8Array> {
  const { file, bytes } = modelFiles[model];
  // Si la descarga anterior se cortó, esta empieza de cero: lo que llegó entonces no cuenta.
  loaded[model] = 0;
  const response = await fetchOk(`${base}paddle/${file}`);
  const parts: Uint8Array[] = [];
  const stream = response.body!.getReader();
  for (let part = await stream.read(); !part.done; part = await stream.read()) {
    parts.push(part.value);
    loaded[model] = Math.min(bytes, loaded[model] + part.value.length);
    post({ type: 'progress', loaded: loaded.detector + loaded.recognizer, total: modelFiles.detector.bytes + modelFiles.recognizer.bytes });
  }

  const whole = new Uint8Array(parts.reduce((sum, p) => sum + p.length, 0));
  let offset = 0;
  for (const p of parts) {
    whole.set(p, offset);
    offset += p.length;
  }

  return whole;
}

async function fetchOk(url: string): Promise<Response> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`${url}: ${response.status} ${response.statusText}`);
  }

  return response;
}

async function handle(request: Exclude<OcrRequest, { type: 'cancel' }>, signal: AbortSignal): Promise<void> {
  let ready: CaptureReader;
  try {
    ready = await getReader();
  } catch (error) {
    post({ type: 'failed', id: request.id, message: messageOf(error), unavailable: true });
    return;
  }

  if (request.type === 'warmUp') {
    post({ type: 'done', id: request.id });
    return;
  }

  try {
    const image = new RgbaImage(request.width, request.height, new Uint8ClampedArray(request.data));
    const { area, reading } = await readFicha(image, ready, signal);
    post({ type: 'done', id: request.id, area, reading });
  } catch (error) {
    post({ type: 'failed', id: request.id, message: messageOf(error), unavailable: false });
  }
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

self.onmessage = ({ data: request }: MessageEvent<OcrRequest>) => {
  if (request.type === 'cancel') {
    running.get(request.id)?.abort();
    return;
  }

  const controller = new AbortController();
  running.set(request.id, controller);
  void handle(request, controller.signal).finally(() => running.delete(request.id));
};
