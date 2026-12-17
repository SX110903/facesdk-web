// Lo que necesita el OCR para correr en Node: decodificar con Skia (@napi-rs/canvas), ampliar con
// el mismo filtro que el navegador y un worker de tesseract.js que lee el modelo de public/ocr.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createCanvas, ImageData, loadImage, type Canvas } from '@napi-rs/canvas';
import { RgbaImage } from '../src/core/ocr/rgbaImage';
import { Area } from '../src/ocr/pixels';
import type { Resize } from '../src/ocr/raster';
import { TesseractRecognizer, createTesseractWorker } from '../src/ocr/tesseractRecognizer';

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

const canvases = new WeakMap<RgbaImage, Canvas>();

/** Resize con Skia, el mismo motor que el canvas de Chrome y que SkiaSharp en escritorio. */
export const resizeInNode: Resize = async (image, width, height, area = new Area(0, 0, width, height)) => {
  let source = canvases.get(image);
  if (source === undefined) {
    source = toCanvas(image);
    canvases.set(image, source);
  }

  const canvas = createCanvas(area.width, area.height);
  const context = canvas.getContext('2d');
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';
  context.drawImage(source, -area.x, -area.y, width, height);
  const { data } = context.getImageData(0, 0, area.width, area.height);
  return new RgbaImage(area.width, area.height, data);
};

/** El mismo reconocedor que usa la web, con el worker de tesseract.js en un hilo de Node. */
export function createNodeRecognizer(): TesseractRecognizer {
  return new TesseractRecognizer({
    createWorker: () => createTesseractWorker({ langPath: join(repositoryRoot, 'public', 'ocr') }),
    resize: resizeInNode,
  });
}
