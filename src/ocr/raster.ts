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

/**
 * Reduce la imagen a width x height promediando los píxeles que caen en cada uno, con la parte de
 * los de los bordes que les toca. La bilineal, sin ese promedio, se salta píxeles y parte las letras.
 */
export function shrinkImage(image: RgbaImage, width: number, height: number): RgbaImage {
  const columns = coverage(image.width, width);
  const narrow = new Float32Array(width * image.height * 4);
  for (let y = 0; y < image.height; y++) {
    for (let x = 0; x < width; x++) {
      const { first, weights } = columns[x]!;
      const o = (y * width + x) * 4;
      for (let j = 0; j < weights.length; j++) {
        const i = (y * image.width + first + j) * 4;
        for (let k = 0; k < 4; k++) {
          narrow[o + k]! += image.data[i + k]! * weights[j]!;
        }
      }
    }
  }

  const rows = coverage(image.height, height);
  const out = new Float32Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    const { first, weights } = rows[y]!;
    for (let j = 0; j < weights.length; j++) {
      const from = (first + j) * width * 4;
      for (let k = 0; k < width * 4; k++) {
        out[y * width * 4 + k]! += narrow[from + k]! * weights[j]!;
      }
    }
  }

  return new RgbaImage(width, height, Uint8ClampedArray.from(out));
}

/** Para cada píxel de destino, el primero de origen que toca y cuánto pesa cada uno de los que toca. */
function coverage(source: number, target: number): { first: number; weights: number[] }[] {
  const step = source / target;
  return Array.from({ length: target }, (_, i) => {
    const start = i * step;
    const end = Math.min(source, start + step);
    const first = Math.floor(start);
    const weights: number[] = [];
    for (let s = first; s < end; s++) {
      weights.push((Math.min(end, s + 1) - Math.max(start, s)) / step);
    }

    return { first, weights };
  });
}
