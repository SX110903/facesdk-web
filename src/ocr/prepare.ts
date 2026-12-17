import type { Composite } from '../core/ocr/composite';
import type { Box } from '../core/ocr/ocrPage';
import type { RgbaImage } from '../core/ocr/rgbaImage';
import { ImagePreparation } from '../core/ocr/textRecognizer';
import {
  Area,
  InkPad,
  blankImage,
  clamp,
  copyArea,
  fill,
  isDark,
  lastInkGroup,
  offsetAt,
  toDarkTextOnLight,
  toGray,
} from './pixels';
import type { Resize } from './raster';

/**
 * Una imagen en gris lista para el OCR. scale es cuánto se amplió, para devolver las posiciones
 * a la escala original; pageWidth y pageHeight, el tamaño de la página en esa escala (la
 * captura o la composición).
 */
export interface PreparedImage {
  readonly gray: Uint8Array;
  readonly width: number;
  readonly height: number;
  readonly scale: number;
  readonly pageWidth: number;
  readonly pageHeight: number;
}

// La ficha se lleva a este ancho: una de 1185 px se amplía al doble, como en escritorio, una
// pequeña hasta el triple y una captura 4K deja de ampliarse.
export const PageWidth = 2400;
const MinPageScale = 1;
const MaxPageScale = 3;

const CompositeUpscale = 3;

// Alto al que se lleva el recuadro de una sola línea, con su margen, y lo que se ampliará como mucho.
export const LineHeight = 48;
const MaxLineScale = 8;
const LinePad = 12;

// Por encima de esto, la captura ampliada gastaría demasiada memoria.
const MaxDecodedSide = 6000;

export function pageScale(width: number, height: number): number {
  return Math.min(clamp(PageWidth / width, MinPageScale, MaxPageScale), MaxDecodedSide / Math.max(width, height));
}

/**
 * Deja la captura como mejor la lee el OCR: ampliada para que la letra pequeña (el código bajo
 * la foto) tenga tamaño suficiente y, si se pide, en grises y con texto oscuro.
 */
export async function preparePage(image: RgbaImage, preparation: ImagePreparation, resize: Resize): Promise<PreparedImage> {
  const scale = pageScale(image.width, image.height);
  const enlarged =
    scale === 1 ? image : await resize(image, enlargedSide(image.width, scale), enlargedSide(image.height, scale));
  const gray = preparation === ImagePreparation.HighContrast ? toDarkTextOnLight(enlarged) : toGray(enlarged);

  return { gray, width: enlarged.width, height: enlarged.height, scale, pageWidth: image.width, pageHeight: image.height };
}

export async function prepareComposite(image: RgbaImage, composite: Composite, resize: Resize): Promise<PreparedImage> {
  const scale = Math.min(CompositeUpscale, MaxDecodedSide / Math.max(image.width, image.height));
  const width = enlargedSide(image.width, scale);
  const height = enlargedSide(image.height, scale);
  const sources = composite.pieces.map((piece) => Area.of(piece.source, scale));

  // De la captura ampliada solo hacen falta los recortes, con el margen que deja lastInkGroup
  // alrededor del número: ampliarla entera era casi todo el tiempo de esta pasada.
  const enlarged = blankImage(width, height);
  for (const source of sources) {
    const part = source.inflate(InkPad).within(width, height);
    copyArea(enlarged, await resize(image, width, height, part), new Area(0, 0, part.width, part.height), part);
  }

  const target = blankImage(Math.ceil(composite.width * scale), Math.ceil(composite.height * scale));

  // El fondo se toma de una esquina del primer recorte, que siempre es fondo de la ficha.
  const corner = composite.pieces[0]!.source;
  const at = offsetAt(enlarged, Math.trunc(corner.x * scale), Math.trunc(corner.y * scale));
  fill(target, enlarged.data.subarray(at, at + 4));

  composite.pieces.forEach((piece, i) => {
    let from = sources[i]!;
    let to = Area.of(piece.target, scale);
    const ink = piece.fitToInk ? lastInkGroup(enlarged, from) : null;
    if (ink !== null) {
      to = new Area(to.x, to.y + (ink.y - from.y), ink.width, ink.height);
      from = ink;
    }

    copyArea(target, enlarged, from, to);
  });

  return {
    gray: toDarkTextOnLight(target),
    width: target.width,
    height: target.height,
    scale,
    pageWidth: composite.width,
    pageHeight: composite.height,
  };
}

/**
 * El recuadro de una línea, ampliado hasta LineHeight de alto, con texto oscuro y un margen
 * blanco alrededor, que Tesseract necesita para encontrar la línea.
 */
export async function prepareLine(image: RgbaImage, box: Box, resize: Resize): Promise<PreparedImage> {
  const scale = Math.min(clamp(LineHeight / box.height, 1, MaxLineScale), MaxDecodedSide / Math.max(box.width, 1));
  const width = enlargedSide(image.width, scale);
  const height = enlargedSide(image.height, scale);
  const line = await resize(image, width, height, Area.of(box, scale).within(width, height));
  // En un recuadro ajustado a un «1» casi todo es trazo y por su brillo parecería texto oscuro:
  // si hay que invertirlo se decide por lo que lo rodea en la captura.
  const around = Area.of(box, 1).inflate(Math.ceil(box.height)).within(image.width, image.height);
  const dark = toDarkTextOnLight(line, isDark(image, around));

  const padded = new Uint8Array((line.width + 2 * LinePad) * (line.height + 2 * LinePad)).fill(255);
  const stride = line.width + 2 * LinePad;
  for (let row = 0; row < line.height; row++) {
    padded.set(dark.subarray(row * line.width, (row + 1) * line.width), (row + LinePad) * stride + LinePad);
  }

  return {
    gray: padded,
    width: stride,
    height: line.height + 2 * LinePad,
    scale,
    pageWidth: box.width,
    pageHeight: box.height,
  };
}

function enlargedSide(side: number, scale: number): number {
  return Math.max(1, Math.trunc(side * scale));
}
