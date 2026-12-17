import type { Box } from '../core/ocr/ocrPage';
import { RgbaImage } from '../core/ocr/rgbaImage';
import { Area, clamp } from './pixels';

/**
 * Amplía image a width x height con el filtro nítido (el cúbico de Skia: con filtros más suaves
 * Tesseract pierde algún valor de la tabla) y devuelve solo el trozo area de la ampliación, o
 * entera si no se da. area tiene que caer dentro de la ampliación.
 */
export type Resize = (image: RgbaImage, width: number, height: number, area?: Area) => Promise<RgbaImage>;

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

// La captura se sube al canvas una vez y vale para todas sus pasadas y recortes.
const bitmaps = new WeakMap<RgbaImage, Promise<ImageBitmap>>();

/**
 * Resize en el navegador. willReadFrequently deja el canvas en la CPU: Skia amplía igual que en
 * Node y en escritorio, y leer los píxeles no espera a la GPU.
 */
export const resizeInBrowser: Resize = async (image, width, height, area = new Area(0, 0, width, height)) => {
  let bitmap = bitmaps.get(image);
  if (bitmap === undefined) {
    bitmap = createImageBitmap(new ImageData(image.data as Uint8ClampedArray<ArrayBuffer>, image.width, image.height));
    bitmaps.set(image, bitmap);
  }

  const canvas = new OffscreenCanvas(area.width, area.height);
  const context = canvas.getContext('2d', { willReadFrequently: true })!;
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';
  context.drawImage(await bitmap, -area.x, -area.y, width, height);
  return new RgbaImage(area.width, area.height, context.getImageData(0, 0, area.width, area.height).data);
};
