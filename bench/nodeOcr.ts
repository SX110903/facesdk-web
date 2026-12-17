// Lo que necesita el OCR para correr en Node: decodificar con Skia (@napi-rs/canvas) y los modelos
// de public/paddle con ONNX Runtime nativo, que lee lo mismo que el wasm del navegador y más rápido.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createCanvas, ImageData, loadImage, type Canvas } from '@napi-rs/canvas';
import * as ort from 'onnxruntime-node';
import { RgbaImage } from '../src/core/ocr/rgbaImage';
import { resizeBilinear } from '../src/ocr/paddle/images';
import { PaddleRecognizer, type ModelRun, type PaddleModel } from '../src/ocr/paddle/paddleRecognizer';
import { parseCharacterDict } from '../src/ocr/paddle/postprocess';

export const repositoryRoot = join(import.meta.dirname, '..');

/** Decodifica un PNG o JPG a RGBA opaco, como decodeImage en el navegador. */
export async function loadRgba(source: string | Uint8Array): Promise<RgbaImage> {
  const image = await loadImage(typeof source === 'string' ? await readFile(source) : source);
  const canvas = createCanvas(image.width, image.height);
  const context = canvas.getContext('2d');
  context.drawImage(image, 0, 0);
  return fromCanvas(canvas);
}

export function fromCanvas(canvas: Canvas): RgbaImage {
  const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
  for (let i = 3; i < data.length; i += 4) {
    data[i] = 255;
  }

  return new RgbaImage(canvas.width, canvas.height, data);
}

export function toCanvas(image: RgbaImage): Canvas {
  const canvas = createCanvas(image.width, image.height);
  canvas.getContext('2d').putImageData(new ImageData(image.data as Uint8ClampedArray<ArrayBuffer>, image.width, image.height), 0, 0);
  return canvas;
}

/** El mismo reconocedor que usa la web. */
export async function createNodeRecognizer(threads = 4): Promise<PaddleRecognizer> {
  const folder = join(repositoryRoot, 'public', 'paddle');
  const createSession = async (model: PaddleModel): Promise<ModelRun> => {
    const file = join(folder, model === 'detector' ? 'det.onnx' : 'rec.onnx');
    const session = await ort.InferenceSession.create(file, { intraOpNumThreads: threads, logSeverityLevel: 3 });
    const [input] = session.inputNames;
    const [output] = session.outputNames;
    return async (data, dims) => {
      const result = await session.run({ [input!]: new ort.Tensor('float32', data, dims) });
      const tensor = result[output!]!;
      return { data: tensor.data as Float32Array, dims: tensor.dims };
    };
  };

  const characters = parseCharacterDict(await readFile(join(folder, 'rec.yml'), 'utf8'));
  return new PaddleRecognizer({ createSession, resize: resizeBilinear, characters });
}
