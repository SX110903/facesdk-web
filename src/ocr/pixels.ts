import { InkColumns } from '../core/ocr/inkColumns';
import type { Box } from '../core/ocr/ocrPage';
import { RgbaImage } from '../core/ocr/rgbaImage';

/** Rectángulo en píxeles enteros de la imagen ya ampliada. */
export class Area {
  constructor(
    readonly x: number,
    readonly y: number,
    readonly width: number,
    readonly height: number,
  ) {}

  static of(box: Box, scale: number): Area {
    return new Area(
      roundHalfEven(box.x * scale),
      roundHalfEven(box.y * scale),
      roundHalfEven(box.width * scale),
      roundHalfEven(box.height * scale),
    );
  }

  inflate(margin: number): Area {
    return new Area(this.x - margin, this.y - margin, this.width + 2 * margin, this.height + 2 * margin);
  }

  /**
   * La parte de una imagen de ese tamaño que se toca al leer este rectángulo. Lo que se sale se
   * lee del borde (colorAt), así que nunca queda vacía: como poco, el borde más cercano.
   */
  within(width: number, height: number): Area {
    const left = clamp(this.x, 0, width - 1);
    const top = clamp(this.y, 0, height - 1);
    const right = clamp(this.x + this.width, left + 1, width);
    const bottom = clamp(this.y + this.height, top + 1, height);
    return new Area(left, top, right - left, bottom - top);
  }
}

/** Margen que lastInkGroup deja alrededor del número. */
export const InkPad = 2;

// Diferencia de brillo con el fondo a partir de la cual un píxel es trazo y no ruido.
const InkContrast = 80;

export function luma(red: number, green: number, blue: number): number {
  return (blue * 29 + green * 150 + red * 77) >> 8;
}

/** El rojo de la ficha: la franja del historial y el icono de alerta junto a los ByC y BOLO. */
export function isRed(red: number, green: number, blue: number): boolean {
  return red > 120 && green * 2 < red && blue * 2 < red;
}

/** Una imagen nueva del tamaño dado, con todo a cero. */
export function blankImage(width: number, height: number): RgbaImage {
  return new RgbaImage(width, height, new Uint8ClampedArray(width * height * 4));
}

/** Posición en data del píxel (x, y); lo que se sale de la imagen se lee del borde. */
export function offsetAt(image: RgbaImage, x: number, y: number): number {
  return (clamp(y, 0, image.height - 1) * image.width + clamp(x, 0, image.width - 1)) * 4;
}

export function brightnessAt(image: RgbaImage, x: number, y: number): number {
  const i = offsetAt(image, x, y);
  const { data } = image;
  return luma(data[i]!, data[i + 1]!, data[i + 2]!);
}

/** Pinta toda la imagen de un color RGBA. */
export function fill(image: RgbaImage, color: ArrayLike<number>): void {
  const { data } = image;
  data.set(color);
  for (let filled = 4; filled < data.length; filled *= 2) {
    data.copyWithin(filled, 0, Math.min(filled, data.length - filled));
  }
}

/**
 * El recuadro del último grupo de trazos de un recorte: el número de una fila, sin el icono rojo
 * ni el hueco que lo separa de la etiqueta. Null si el recorte está vacío.
 */
export function lastInkGroup(image: RgbaImage, area: Area): Area | null {
  const background = brightnessAt(image, area.x, area.y);
  const { data } = image;
  const isInk = (x: number, y: number): boolean => {
    const i = offsetAt(image, x, y);
    const red = data[i]!;
    const green = data[i + 1]!;
    const blue = data[i + 2]!;
    return !isRed(red, green, blue) && Math.abs(luma(red, green, blue) - background) > InkContrast;
  };

  const columns: boolean[] = [];
  for (let x = area.x; x < area.x + area.width; x++) {
    columns.push(anyIn(area.y, area.y + area.height, (y) => isInk(x, y)));
  }

  // Entre cifras hay uno o dos píxeles; entre el icono y el número, medio carácter.
  const group = InkColumns.lastGroup(columns, Math.trunc(area.height / 5));
  if (group === null) {
    return null;
  }

  const left = area.x + group.start;
  const right = area.x + group.end;
  const rows: number[] = [];
  for (let y = area.y; y < area.y + area.height; y++) {
    if (anyIn(left, right + 1, (x) => isInk(x, y))) {
      rows.push(y);
    }
  }

  return new Area(left, rows[0]!, right - left + 1, rows[rows.length - 1]! - rows[0]! + 1).inflate(InkPad);
}

/** Copia un rectángulo de otra imagen, recortando lo que se salga de cualquiera de las dos. */
export function copyArea(target: RgbaImage, source: RgbaImage, from: Area, to: Area): void {
  const left = Math.max(0, -from.x, -to.x);
  const width = Math.min(from.width, to.width, source.width - from.x, target.width - to.x) - left;
  if (width <= 0) {
    return;
  }

  for (let row = 0; row < Math.min(from.height, to.height); row++) {
    const sourceY = from.y + row;
    const targetY = to.y + row;
    if (sourceY < 0 || sourceY >= source.height || targetY < 0 || targetY >= target.height) {
      continue;
    }

    const start = (sourceY * source.width + from.x + left) * 4;
    target.data.set(source.data.subarray(start, start + width * 4), (targetY * target.width + to.x + left) * 4);
  }
}

/** Escala de grises de 8 bits, tal cual. */
export function toGray(image: RgbaImage): Uint8Array {
  const { data } = image;
  const gray = new Uint8Array(image.width * image.height);
  for (let i = 0, p = 0; i < gray.length; i++, p += 4) {
    gray[i] = luma(data[p]!, data[p + 1]!, data[p + 2]!);
  }

  return gray;
}

/**
 * Escala de grises y, si la imagen es oscura como la del MDC, invertida para que el texto quede
 * negro sobre blanco. El rojo de la ficha (la franja y el icono de alerta junto a los ByC y BOLO)
 * se borra: el OCR confunde el icono con un 2.
 */
export function toDarkTextOnLight(image: RgbaImage, invert = isDark(image, new Area(0, 0, image.width, image.height))): Uint8Array {
  const { data } = image;
  const gray = new Uint8Array(image.width * image.height);
  for (let i = 0, p = 0; i < gray.length; i++, p += 4) {
    const value = luma(data[p]!, data[p + 1]!, data[p + 2]!);
    gray[i] = isRed(data[p]!, data[p + 1]!, data[p + 2]!) ? 255 : invert ? 255 - value : value;
  }

  return gray;
}

/** Si el brillo medio de area, sin contar el rojo, es el de un fondo oscuro. area cae dentro de image. */
export function isDark(image: RgbaImage, area: Area): boolean {
  const { data } = image;
  let total = 0;
  let counted = 0;
  for (let y = area.y; y < area.y + area.height; y++) {
    for (let p = (y * image.width + area.x) * 4, end = p + area.width * 4; p < end; p += 4) {
      if (!isRed(data[p]!, data[p + 1]!, data[p + 2]!)) {
        total += luma(data[p]!, data[p + 1]!, data[p + 2]!);
        counted++;
      }
    }
  }

  return total < 128 * Math.max(1, counted);
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

// Math.Round de C#, como en escritorio: un .5 va al par (148,5 -> 148), no hacia arriba.
function roundHalfEven(value: number): number {
  const rounded = Math.round(value);
  return rounded - value === 0.5 && rounded % 2 !== 0 ? rounded - 1 : rounded;
}

function anyIn(from: number, to: number, test: (i: number) => boolean): boolean {
  for (let i = from; i < to; i++) {
    if (test(i)) {
      return true;
    }
  }

  return false;
}
