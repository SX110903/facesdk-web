import type { Composite } from '../../core/ocr/composite';
import { InkColumns } from '../../core/ocr/inkColumns';
import { Box } from '../../core/ocr/ocrPage';
import { RgbaImage } from '../../core/ocr/rgbaImage';

/** Rectángulo en píxeles enteros. */
export interface Area {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

// Diferencia de brillo con el fondo a partir de la cual un píxel es trazo y no ruido.
const InkContrast = 80;
const InkPad = 1;

/** El trozo de la imagen que toca un recuadro: redondeado hacia fuera y dentro de la imagen, como poco un píxel. */
export function areaOf(box: Box, image: RgbaImage): Area {
  const x = clamp(Math.floor(box.x), 0, image.width - 1);
  const y = clamp(Math.floor(box.y), 0, image.height - 1);
  const right = clamp(Math.ceil(box.right), x + 1, image.width);
  const bottom = clamp(Math.ceil(box.bottom), y + 1, image.height);
  return { x, y, width: right - x, height: bottom - y };
}

export function crop(image: RgbaImage, area: Area): RgbaImage {
  const data = new Uint8ClampedArray(area.width * area.height * 4);
  for (let row = 0; row < area.height; row++) {
    const from = ((area.y + row) * image.width + area.x) * 4;
    data.set(image.data.subarray(from, from + area.width * 4), row * area.width * 4);
  }

  return new RgbaImage(area.width, area.height, data);
}

/** Interpolación bilineal con los mismos centros de píxel que cv2.resize, con la que se entrenó PaddleOCR. */
export function resizeBilinear(image: RgbaImage, width: number, height: number): RgbaImage {
  const { data, width: sourceWidth, height: sourceHeight } = image;
  const out = new Uint8ClampedArray(width * height * 4);
  const scaleX = sourceWidth / width;
  const scaleY = sourceHeight / height;

  for (let y = 0; y < height; y++) {
    const fy = Math.max(0, (y + 0.5) * scaleY - 0.5);
    const y0 = Math.min(Math.floor(fy), sourceHeight - 1);
    const y1 = Math.min(y0 + 1, sourceHeight - 1);
    const wy = fy - y0;
    for (let x = 0; x < width; x++) {
      const fx = Math.max(0, (x + 0.5) * scaleX - 0.5);
      const x0 = Math.min(Math.floor(fx), sourceWidth - 1);
      const x1 = Math.min(x0 + 1, sourceWidth - 1);
      const wx = fx - x0;
      const a = (y0 * sourceWidth + x0) * 4;
      const b = (y0 * sourceWidth + x1) * 4;
      const c = (y1 * sourceWidth + x0) * 4;
      const d = (y1 * sourceWidth + x1) * 4;
      const o = (y * width + x) * 4;
      for (let k = 0; k < 4; k++) {
        out[o + k] = (data[a + k]! * (1 - wx) + data[b + k]! * wx) * (1 - wy) + (data[c + k]! * (1 - wx) + data[d + k]! * wx) * wy;
      }
    }
  }

  return new RgbaImage(width, height, out);
}

/**
 * Port de Pixels.ToDarkTextOnLight, en RGBA gris: invertida si la imagen es oscura como la del
 * MDC y sin el rojo de la ficha (la franja y el icono de alerta, que el OCR confunde con un 2).
 */
export function toDarkTextOnLight(image: RgbaImage): RgbaImage {
  const { data } = image;
  const gray = new Uint8Array(image.width * image.height);
  let total = 0;
  let counted = 0;

  for (let p = 0; p < gray.length; p++) {
    const i = p * 4;
    gray[p] = luma(data[i]!, data[i + 1]!, data[i + 2]!);
    if (!isRed(data[i]!, data[i + 1]!, data[i + 2]!)) {
      total += gray[p]!;
      counted++;
    }
  }

  const invert = total < 128 * Math.max(1, counted);
  const out = new Uint8ClampedArray(data.length);
  for (let p = 0; p < gray.length; p++) {
    const i = p * 4;
    const value = isRed(data[i]!, data[i + 1]!, data[i + 2]!) ? 255 : invert ? 255 - gray[p]! : gray[p]!;
    out[i] = out[i + 1] = out[i + 2] = value;
    out[i + 3] = 255;
  }

  return new RgbaImage(image.width, image.height, out);
}

/**
 * El recuadro del trazo dentro de una caja del detector. La caja lleva el margen que espera el
 * reconocedor; FichaReader mide con la altura de la letra, como en las palabras de Tesseract.
 */
export function inkBounds(image: RgbaImage, box: Box): Box | null {
  const area = areaOf(box, image);
  const lumas = new Uint8Array(area.width * area.height);
  const histogram = new Uint32Array(256);
  for (let y = 0; y < area.height; y++) {
    for (let x = 0; x < area.width; x++) {
      const i = ((area.y + y) * image.width + area.x + x) * 4;
      const value = luma(image.data[i]!, image.data[i + 1]!, image.data[i + 2]!);
      lumas[y * area.width + x] = value;
      histogram[value]!++;
    }
  }

  // El fondo es el tono que más se repite: la letra ocupa menos.
  const background = histogram.indexOf(Math.max(...histogram));
  const isInk = (x: number, y: number): boolean => Math.abs(lumas[y * area.width + x]! - background) > InkContrast;
  const inkRows = Array.from({ length: area.height }, (_, y) => Array.from({ length: area.width }, (_, x) => x).some((x) => isInk(x, y)));

  // Las filas de la línea, desde la más cercana al centro, sin los trozos de las de arriba y abajo
  // que caen en el margen. Se saltan huecos pequeños, como el de una tilde o el punto de la i.
  const center = area.height >> 1;
  const seed = [...inkRows.keys()].filter((y) => inkRows[y]).sort((a, b) => Math.abs(a - center) - Math.abs(b - center))[0];
  const rows = seed === undefined ? null : InkColumns.groupAround(inkRows, seed, Math.max(1, Math.round(area.height / 10)));
  if (rows === null) {
    return null;
  }

  const inkColumns = Array.from({ length: area.width }, (_, x) =>
    Array.from({ length: rows.end - rows.start + 1 }, (_, j) => rows.start + j).some((y) => isInk(x, y)),
  );
  const left = inkColumns.indexOf(true);
  const right = inkColumns.lastIndexOf(true);

  return new Box(area.x + left, area.y + rows.start, right - left + 1, rows.end - rows.start + 1);
}

/**
 * Port de OcrImage.Compose a escala 1: PaddleOCR ya amplía cada línea a 48 px de alto, así que
 * ampliar antes solo encarecería la detección.
 */
export function compose(image: RgbaImage, composite: Composite): RgbaImage {
  const width = Math.max(1, Math.ceil(composite.width));
  const height = Math.max(1, Math.ceil(composite.height));
  const data = new Uint8ClampedArray(width * height * 4);
  const target = new RgbaImage(width, height, data);

  // El fondo se toma de una esquina del primer recorte, que siempre es fondo de la ficha.
  const corner = composite.pieces[0]?.source;
  const background = corner ? colorAt(image, Math.round(corner.x), Math.round(corner.y)) : [0, 0, 0, 255];
  for (let i = 0; i < data.length; i += 4) {
    data.set(background, i);
  }

  for (const piece of composite.pieces) {
    let from = rounded(piece.source);
    let to = rounded(piece.target);
    const ink = piece.fitToInk ? lastInkGroup(image, from) : null;
    if (ink) {
      to = { x: to.x, y: to.y + (ink.y - from.y), width: ink.width, height: ink.height };
      from = ink;
    }

    copy(image, from, target, to);
  }

  return target;
}

/**
 * Port de Pixels.LastInkGroup: el recuadro del último grupo de trazos de un recorte, el número
 * de una fila sin el icono rojo ni el hueco que lo separa de la etiqueta.
 */
function lastInkGroup(image: RgbaImage, area: Area): Area | null {
  const [r, g, b] = colorAt(image, area.x, area.y);
  const background = luma(r!, g!, b!);
  const isInk = (x: number, y: number): boolean => {
    const [red, green, blue] = colorAt(image, x, y);
    return !isRed(red!, green!, blue!) && Math.abs(luma(red!, green!, blue!) - background) > InkContrast;
  };

  const columns = Array.from({ length: area.width }, (_, i) =>
    Array.from({ length: area.height }, (_, j) => j).some((j) => isInk(area.x + i, area.y + j)),
  );

  // Entre cifras hay uno o dos píxeles; entre el icono y el número, medio carácter.
  const group = InkColumns.lastGroup(columns, Math.floor(area.height / 5));
  if (group === null) {
    return null;
  }

  const left = area.x + group.start;
  const right = area.x + group.end;
  const rows = Array.from({ length: area.height }, (_, j) => area.y + j).filter((y) =>
    Array.from({ length: right - left + 1 }, (_, i) => left + i).some((x) => isInk(x, y)),
  );

  return {
    x: left - InkPad,
    y: rows[0]! - InkPad,
    width: right - left + 1 + 2 * InkPad,
    height: rows[rows.length - 1]! - rows[0]! + 1 + 2 * InkPad,
  };
}

/** Copia un rectángulo de otra imagen, recortando lo que se salga de cualquiera de las dos. */
function copy(source: RgbaImage, from: Area, target: RgbaImage, to: Area): void {
  const width = Math.min(from.width, to.width);
  for (let row = 0; row < Math.min(from.height, to.height); row++) {
    for (let column = 0; column < width; column++) {
      const sx = from.x + column;
      const sy = from.y + row;
      const tx = to.x + column;
      const ty = to.y + row;
      if (sx >= 0 && sy >= 0 && sx < source.width && sy < source.height && tx >= 0 && ty >= 0 && tx < target.width && ty < target.height) {
        const s = (sy * source.width + sx) * 4;
        target.data.set(source.data.subarray(s, s + 4), (ty * target.width + tx) * 4);
      }
    }
  }
}

function colorAt(image: RgbaImage, x: number, y: number): number[] {
  const i = (clamp(y, 0, image.height - 1) * image.width + clamp(x, 0, image.width - 1)) * 4;
  return [image.data[i]!, image.data[i + 1]!, image.data[i + 2]!, image.data[i + 3]!];
}

function rounded(box: Box): Area {
  return { x: Math.round(box.x), y: Math.round(box.y), width: Math.round(box.width), height: Math.round(box.height) };
}

function isRed(red: number, green: number, blue: number): boolean {
  return red > 120 && green * 2 < red && blue * 2 < red;
}

function luma(red: number, green: number, blue: number): number {
  return (blue * 29 + green * 150 + red * 77) >> 8;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}
