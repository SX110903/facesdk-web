import { Box } from '../core/ocr/ocrPage';
import type { RgbaImage } from '../core/ocr/rgbaImage';

interface Bar {
  readonly x: number;
  readonly y: number;
  readonly right: number;
  readonly bottom: number;
}

// Se mira un píxel de cada StepX en cada fila de cada StepY: la barra mide cientos de píxeles.
const StepX = 4;
const StepY = 2;

// La barra amarilla mide unas 21 veces su alto. La franja de color de un panel, más de 100.
const MinBarWidth = 200;
const MinBarHeight = 8;
const MinBarRatio = 6;
const MaxBarRatio = 50;

// Hueco dentro de la barra que no la corta: las letras del título.
const MaxRunGap = 16;

// Entre dos paneles hay un cuarto del alto de la barra; bajo el último, la ventana sigue más de
// medio alto. Pasado este hueco ya no queda ficha: lo de debajo es el juego, que puede ser gris.
const MaxPanelGap = 0.45;

/**
 * La ficha dentro de una captura: desde la franja del título de la ventana del MDC (o la barra
 * amarilla de «Ficha Gubernamental», si la captura empieza ahí) hasta el final del último panel,
 * y del ancho de la barra. Null si no aparece la barra: entonces se lee la captura entera.
 */
export function locateFicha(image: RgbaImage): Box | null {
  const bar = findBar(image);
  if (bar === null) {
    return null;
  }

  const top = titleTop(image, bar);
  return new Box(bar.x, top, bar.right - bar.x, panelsBottom(image, bar) - top);
}

function findBar(image: RgbaImage): Bar | null {
  let best: Bar | null = null;
  let band: { top: number; bottom: number; left: number; right: number } | null = null;

  for (let y = 0; y < image.height + StepY; y += StepY) {
    const run = y < image.height ? longestYellowRun(image, y) : null;
    const continues = run !== null && band !== null && run.start <= band.right && run.end >= band.left;

    if (band !== null && !continues) {
      const bar = refine(image, band);
      if (bar !== null && (best === null || bar.right - bar.x > best.right - best.x)) {
        best = bar;
      }

      band = null;
    }

    if (run === null) {
      continue;
    }

    band = band === null
      ? { top: y, bottom: y, left: run.start, right: run.end }
      : { top: band.top, bottom: y, left: Math.min(band.left, run.start), right: Math.max(band.right, run.end) };
  }

  return best;
}

/** El tramo amarillo más largo de la fila, si llega a MinBarWidth. */
function longestYellowRun(image: RgbaImage, y: number): { start: number; end: number } | null {
  let best: { start: number; end: number } | null = null;
  let start = -1;
  let last = -1;
  const close = (): void => {
    if (start >= 0 && last + 1 - start >= MinBarWidth && (best === null || last - start > best.end - best.start)) {
      best = { start, end: last };
    }
  };

  for (let x = 0; x < image.width; x += StepX) {
    if (isBarYellow(image, x, y)) {
      if (start < 0 || x - last > MaxRunGap) {
        close();
        start = x;
      }

      last = x;
    }
  }

  close();
  return best;
}

/** Ajusta al píxel los bordes de un grupo de filas amarillas y descarta lo que no tiene forma de barra. */
function refine(image: RgbaImage, band: { top: number; bottom: number; left: number; right: number }): Bar | null {
  const isBarRow = (y: number): boolean =>
    y >= 0 && y < image.height && share(image, band.left, band.right, y, isBarYellow) >= 0.5;

  let top = band.top;
  while (isBarRow(top - 1)) {
    top--;
  }

  let bottom = band.bottom + 1;
  while (isBarRow(bottom)) {
    bottom++;
  }

  // El logo redondo tapa el borde izquierdo en casi toda la altura: se buscan los bordes en
  // todas las filas, con paso 1 desde lo que dio el barrido.
  let x = band.left;
  let right = band.right;
  for (let y = top; y < bottom; y++) {
    while (x > 0 && isBarYellow(image, x - 1, y)) {
      x--;
    }

    while (right + 1 < image.width && isBarYellow(image, right + 1, y)) {
      right++;
    }
  }

  const width = right + 1 - x;
  const height = bottom - top;
  if (width < MinBarWidth || height < MinBarHeight || width < MinBarRatio * height || width > MaxBarRatio * height) {
    return null;
  }

  // La barra es amarilla casi entera; un rótulo ámbar (el nombre, «Información personal»), no.
  let yellow = 0;
  for (let y = top; y < bottom; y++) {
    yellow += share(image, x, right, y, isBarYellow);
  }

  if (yellow < 0.7 * height) {
    return null;
  }

  // Debajo de la barra empieza la ficha, oscura. Un cartel amarillo del juego no suele tenerla.
  const below = Math.min(image.height - 1, bottom + Math.max(2, Math.round(height / 5)));
  if (share(image, x, right, below, (pixels, px, py) => brightness(pixels, px, py) < 60) < 0.6) {
    return null;
  }

  return { x, y: top, right: right + 1, bottom };
}

/**
 * Encima de la barra hay un hueco con el fondo de la ficha y, si la captura lo incluye, la franja
 * con el título de la ventana del MDC. En el hueco se compara solo el brillo: el JPEG mancha de
 * color el fondo junto a la barra, pero no lo aclara. La franja, más lejos, es gris neutro: el
 * cielo del juego que haya encima puede tener su brillo, pero no su color.
 */
function titleTop(image: RgbaImage, bar: Bar): number {
  const height = bar.bottom - bar.y;
  const limit = Math.max(0, bar.y - 2 * height);
  const rowIs = (y: number, needed: number, test: PixelTest): boolean => share(image, bar.x, bar.right - 1, y, test) >= needed;

  let y = bar.y - 1;
  while (y >= limit && rowIs(y, 0.8, (pixels, x, py) => brightness(pixels, x, py) <= 25)) {
    y--;
  }

  const stripBottom = y;
  while (y >= limit && rowIs(y, 0.75, isGray)) {
    y--;
  }

  return stripBottom - y >= 0.2 * height ? y + 1 : bar.y;
}

/**
 * Debajo de la barra, los paneles: gris algo más claro que el fondo y con una franja de color
 * arriba. Se baja mientras sigan apareciendo; el final del último es el final de la ficha.
 */
function panelsBottom(image: RgbaImage, bar: Bar): number {
  const height = bar.bottom - bar.y;
  let lastPanel = -1;

  for (let y = bar.bottom; y < image.height; y++) {
    if (share(image, bar.x, bar.right - 1, y, isPanel) >= 0.35) {
      lastPanel = y;
    } else if (lastPanel < 0 ? y - bar.bottom > 2 * height : y - lastPanel > MaxPanelGap * height) {
      break;
    }
  }

  // Sin paneles a la vista, lo que mide la ficha de ejemplo con ese ancho de barra, con margen.
  return lastPanel < 0 ? Math.min(image.height, bar.y + Math.ceil(0.4 * (bar.right - bar.x))) : lastPanel + 1;
}

type PixelTest = (image: RgbaImage, x: number, y: number) => boolean;

/** Parte de los píxeles de la fila y, entre left y right, que cumplen test. */
function share(image: RgbaImage, left: number, right: number, y: number, test: PixelTest): number {
  let hits = 0;
  let total = 0;
  for (let x = left; x <= right; x += StepX) {
    total++;
    if (test(image, x, y)) {
      hits++;
    }
  }

  return total === 0 ? 0 : hits / total;
}

// El ámbar de la barra (#FFC20E), con margen para el JPEG.
function isBarYellow(image: RgbaImage, x: number, y: number): boolean {
  const i = (y * image.width + x) * 4;
  const { data } = image;
  const red = data[i]!;
  const green = data[i + 1]!;
  const blue = data[i + 2]!;
  return red > 180 && green > 120 && blue < 110 && red > green + 25 && green > blue + 80;
}

// El gris del panel o el color vivo de su franja (ámbar o rojo).
function isPanel(image: RgbaImage, x: number, y: number): boolean {
  const i = (y * image.width + x) * 4;
  const { data } = image;
  const red = data[i]!;
  const green = data[i + 1]!;
  const blue = data[i + 2]!;
  return isGray(image, x, y) || (Math.max(red, green, blue) - Math.min(red, green, blue) >= 100 && luma(red, green, blue) >= 60);
}

// El gris neutro de los paneles y de la franja del título, algo más claro que el fondo.
function isGray(image: RgbaImage, x: number, y: number): boolean {
  const i = (y * image.width + x) * 4;
  const { data } = image;
  const red = data[i]!;
  const green = data[i + 1]!;
  const blue = data[i + 2]!;
  const value = luma(red, green, blue);
  return Math.max(red, green, blue) - Math.min(red, green, blue) <= 12 && value >= 26 && value <= 45;
}

function brightness(image: RgbaImage, x: number, y: number): number {
  const i = (y * image.width + x) * 4;
  return luma(image.data[i]!, image.data[i + 1]!, image.data[i + 2]!);
}

/** Brillo de un píxel, con los pesos de BT.601 en enteros. */
function luma(red: number, green: number, blue: number): number {
  return (blue * 29 + green * 150 + red * 77) >> 8;
}
