import { InkColumns } from '../core/ocr/inkColumns';
import { Box } from '../core/ocr/ocrPage';
import { RgbaImage } from '../core/ocr/rgbaImage';

// Diferencia de brillo con el fondo de la ficha a partir de la cual un píxel es de la foto.
const contrast = 24;

// Parte de una fila o columna que tiene que ser foto para contar como tal.
const filled = 0.3;

// La estimación es cuadrada, pero hay fotos bastante más altas que anchas: se mira hasta aquí por encima.
const extraAbove = 0.8;

/** Un rectángulo en píxeles enteros, como el PixelRect de Avalonia. */
interface PixelRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Recorta la foto de la ficha para el informe. */
export class FacePhoto {
  /**
   * El lector solo sabe dónde cae la foto más o menos. Aquí se busca alrededor el bloque
   * que se distingue del fondo y que contiene el centro de esa estimación; si no aparece,
   * se recorta la estimación tal cual. Null si la estimación cae fuera de la imagen: es
   * cuando en escritorio el recorte fallaba y el informe se quedaba sin foto.
   */
  static crop(image: RgbaImage, around: Box): RgbaImage | null {
    const margin = around.width * 0.15;
    const above = around.height * extraAbove;
    const area = clamp(
      new Box(around.x - margin, around.y - above, around.width + 2 * margin, around.height + above + margin),
      image,
    );
    if (!inside(area, { x: 0, y: 0, width: image.width, height: image.height })) {
      return null;
    }

    const photo = findPhoto(image, area, around) ?? clamp(around, image);
    return inside(photo, area) ? crop(image, photo) : null;
  }
}

function findPhoto(image: RgbaImage, area: PixelRect, estimate: Box): PixelRect | null {
  if (area.width < 8 || area.height < 8) {
    return null;
  }

  // A la izquierda de la foto, a su altura, no hay más que el fondo de la ficha.
  const backgroundRow = Math.min(Math.max(Math.trunc(estimate.centerY - area.y), 0), area.height - 1);
  const background = brightness(image, area.x, area.y + backgroundRow);
  const isPhoto = (x: number, y: number) =>
    Math.abs(brightness(image, area.x + x, area.y + y) - background) > contrast;

  const gap = Math.trunc(estimate.width * 0.05);
  const rows = Array.from({ length: area.height }, (_, y) => count(area.width, (x) => isPhoto(x, y)) > area.width * filled);
  const vertical = InkColumns.groupAround(rows, Math.trunc(estimate.centerY - area.y), gap);
  if (vertical === null) {
    return null;
  }

  // Las columnas se miden solo entre esas filas: la franja de arriba de la ficha, que también
  // destaca sobre el fondo, no debe ensanchar la foto.
  const height = vertical.end - vertical.start + 1;
  const columns = Array.from(
    { length: area.width },
    (_, x) => count(height, (y) => isPhoto(x, vertical.start + y)) > height * filled,
  );
  const horizontal = InkColumns.groupAround(columns, Math.trunc(estimate.centerX - area.x), gap);
  if (horizontal === null || horizontal.end - horizontal.start < estimate.width * 0.5) {
    return null;
  }

  return { x: area.x + horizontal.start, y: area.y + vertical.start, width: horizontal.end - horizontal.start + 1, height };
}

// Con los redondeos del Clamp de escritorio: hacia cero y al menos un píxel de lado.
function clamp(box: Box, image: RgbaImage): PixelRect {
  const x = Math.trunc(Math.max(0, box.x));
  const y = Math.trunc(Math.max(0, box.y));
  const right = Math.trunc(Math.min(image.width, box.right));
  const bottom = Math.trunc(Math.min(image.height, box.bottom));
  return { x, y, width: Math.max(1, right - x), height: Math.max(1, bottom - y) };
}

function inside(inner: PixelRect, outer: PixelRect): boolean {
  return (
    inner.x >= outer.x &&
    inner.y >= outer.y &&
    inner.x + inner.width <= outer.x + outer.width &&
    inner.y + inner.height <= outer.y + outer.height
  );
}

function crop(image: RgbaImage, rect: PixelRect): RgbaImage {
  const stride = rect.width * 4;
  const data = new Uint8ClampedArray(stride * rect.height);
  for (let row = 0; row < rect.height; row++) {
    const start = ((rect.y + row) * image.width + rect.x) * 4;
    data.set(image.data.subarray(start, start + stride), row * stride);
  }

  return new RgbaImage(rect.width, rect.height, data);
}

function brightness(image: RgbaImage, x: number, y: number): number {
  const i = (y * image.width + x) * 4;
  return (image.data[i] * 77 + image.data[i + 1] * 150 + image.data[i + 2] * 29) >> 8;
}

function count(length: number, predicate: (i: number) => boolean): number {
  let total = 0;
  for (let i = 0; i < length; i++) {
    if (predicate(i)) {
      total++;
    }
  }

  return total;
}
