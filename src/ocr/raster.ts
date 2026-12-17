import type { Box } from '../core/ocr/ocrPage';
import { RgbaImage } from '../core/ocr/rgbaImage';

/** Recorta box redondeando hacia fuera; lo que se sale de la imagen se queda fuera. */
export function cropImage(image: RgbaImage, box: Box): RgbaImage {
  const left = clamp(Math.floor(box.x), 0, image.width - 1);
  const top = clamp(Math.floor(box.y), 0, image.height - 1);
  const right = clamp(Math.ceil(box.right), left + 1, image.width);
  const bottom = clamp(Math.ceil(box.bottom), top + 1, image.height);
  const width = right - left;
  const data = new Uint8ClampedArray(width * (bottom - top) * 4);

  for (let row = top; row < bottom; row++) {
    const start = (row * image.width + left) * 4;
    data.set(image.data.subarray(start, start + width * 4), (row - top) * width * 4);
  }

  return new RgbaImage(width, bottom - top, data);
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}
