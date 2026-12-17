import { Box } from '../core/ocr/ocrPage';
import type { RgbaImage } from '../core/ocr/rgbaImage';

interface Bar {
  readonly x: number;
  readonly y: number;
  readonly right: number;
  readonly bottom: number;
  /** Brillo del fondo de la ventana poco por debajo de la barra, donde ya no llega su amarillo. */
  readonly background: number;
}

/** Dónde está la ficha en la captura y dónde acaba su barra amarilla, en píxeles de la captura. */
export interface FichaLocation {
  readonly area: Box;
  readonly barBottom: number;
  /** Lo que mide la barra entera, aunque algo tape un extremo o el borde de la pantalla la corte. */
  readonly barWidth: number;
  /** Falta un trozo de la barra y no se sabe cuánto por cada lado: el área se ha alargado por los dos. */
  readonly unknownEnd: boolean;
}

// Se mira un píxel de cada StepX en cada fila de cada StepY: la barra mide cientos de píxeles.
const StepX = 4;
const StepY = 2;

// La barra amarilla mide unas 21 veces su alto. La franja de color de un panel, más de 100.
const MinBarWidth = 200;
const MinBarHeight = 8;
const MinBarRatio = 6;
const MaxBarRatio = 50;

// La barra entera mide 21,2 veces su alto. Si se ve bastante más corta, algo tapa un extremo.
const BarRatio = 21.2;
const MinVisibleRatio = 20;

// Junto a un extremo de la barra se ve el margen de la ventana, con el brillo de su fondo; el JPEG
// lo mueve unos pocos niveles. Si se aparta más, algo tapa ese extremo: un recuadro negro lo
// oscurece y uno gris, como una notificación, lo aclara.
const MaxMarginShift = 10;

// Cuánto más rojo que azul queda la barra bajo un recuadro oscuro que la deja tan apagada como el
// fondo: con uno negro al 90 %, 25 niveles. El fondo y la barra de desplazamiento son grises.
const MinDimmedYellow = 16;

// Cuánto más azul que rojo es el logo. Un icono blanco, gris o negro no llega; el JPEG mueve unos 10.
const MinLogoBlue = 30;

// Hueco dentro de la barra que no la corta: las letras del título.
const MaxRunGap = 16;

// La franja del título mide la mitad que la barra; lo gris que siga por encima ya es el juego.
const MaxStripHeight = 0.55;

// Entre dos paneles hay un cuarto del alto de la barra; bajo el último, la ventana sigue más de
// medio alto. Pasado este hueco ya no queda ficha: lo de debajo es el juego, que puede ser gris.
const MaxPanelGap = 0.45;

/**
 * La ficha dentro de una captura: desde la franja del título de la ventana del MDC (o la barra
 * amarilla de «Ficha Gubernamental», si la captura empieza ahí) hasta el final del último panel,
 * y del ancho de la barra. Null si no aparece la barra: entonces se lee la captura entera.
 */
export function locateFicha(image: RgbaImage): FichaLocation | null {
  const bars = findBars(image);
  if (bars.length === 0) {
    return null;
  }

  // La más ancha es la ficha. Si hay otra debajo, como dos capturas pegadas, acaba donde empieza aquella.
  const bar = bars.reduce((best, other) => (other.right - other.x > best.right - best.x ? other : best));
  const next = bars.find((other) => other.y >= bar.bottom);
  const end = next === undefined ? image.height : titleTop(image, next);
  const whole = { ...bar, ...widened(image, bar) };
  const top = titleTop(image, bar);
  const area = new Box(whole.x, top, whole.right - whole.x, panelsBottom(image, whole, end) - top);
  return { area, barBottom: bar.bottom, barWidth: fullWidth(bar), unknownEnd: whole.unknownEnd };
}

/** Las barras amarillas de la captura, de arriba abajo. */
function findBars(image: RgbaImage): Bar[] {
  const bars: Bar[] = [];
  let band: { top: number; bottom: number; left: number; right: number } | null = null;

  for (let y = 0; y < image.height + StepY; y += StepY) {
    const run = y < image.height ? longestYellowRun(image, y) : null;
    const continues = run !== null && band !== null && run.start <= band.right && run.end >= band.left;

    if (band !== null && !continues) {
      const bar = refine(image, band);
      if (bar !== null) {
        bars.push(bar);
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

  return bars;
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
  // Su brillo es la referencia de los grises de la ficha: un filtro del juego o una captura HDR
  // los mueven todos a la vez.
  const below = Math.min(image.height - 1, bottom + Math.max(2, Math.round(height / 5)));
  const lumas: number[] = [];
  for (let px = x; px <= right; px += StepX) {
    lumas.push(brightness(image, px, below));
  }

  if (lumas.filter((value) => value < 60).length < 0.6 * lumas.length) {
    return null;
  }

  return { x, y: top, right: right + 1, bottom, background: lumas.sort((a, b) => a - b)[lumas.length >> 1]! };
}

/**
 * Los extremos de la ficha cuando algo tapa un extremo de la barra: el chat del juego, una
 * notificación o el borde de la pantalla. Por el lado tapado se alarga hasta lo que mide la barra
 * entera, y el lado lo dice el logo redondo del extremo izquierdo: si se ve, ese extremo es el de
 * verdad. Si no, el izquierdo está tapado o fuera de la imagen, y el derecho también si junto a él
 * no se ve el margen de la ventana. Entonces no se sabe cuánto falta por cada lado: se alargan los
 * dos, porque un recorte por la mitad del nombre o de los valores los deja a medias, y se avisa: lo
 * que haya del juego a un lado se lee como valores.
 */
function widened(image: RgbaImage, bar: Bar): { x: number; right: number; unknownEnd: boolean } {
  const missing = fullWidth(bar) - (bar.right - bar.x);
  if (missing === 0) {
    return { x: bar.x, right: bar.right, unknownEnd: false };
  }

  const logo = logoAt(image, bar);
  const whole = Math.min(image.width, bar.right + missing);
  if (logo === 'blue') {
    return { x: bar.x, right: whole, unknownEnd: false };
  }

  // A x1 aún cae dentro de los 17 px de fondo que hay entre la barra y la de desplazamiento. Medio
  // alto más allá, si el extremo es el de verdad, sigue la ventana, gris.
  const height = bar.bottom - bar.y;
  const reach = Math.max(3, Math.round(height / 18));
  const rightMargin = bar.right - 1 + reach;
  const right = isCovered(image, bar, rightMargin) || isDimmed(image, bar, bar.right + (height >> 1));
  // Con la barra pegada al borde izquierdo de la imagen, el logo ha quedado fuera y por ahí no hay
  // nada que añadir. Si aun así falta un trozo, o el borde corta la ficha más allá del logo o algo
  // tapa también el extremo derecho, como un recuadro del color del fondo, que junto a la barra no
  // se distingue del margen. Por eso se alarga por la derecha y, si no se ve tapada, se avisa.
  const atEdge = bar.x < reach;
  // Lo mismo si donde va el logo hay algo de su tamaño que no es azul y a su izquierda se ve el margen
  // de la ventana: es el logo bajo un filtro que le quita el azul (cálido, sepia, modo noche), con el
  // extremo derecho bajo un recuadro del color del fondo, o un icono del juego pegado a uno así que
  // tapa el logo.
  const unsure = !right && logo === 'other' && !isCovered(image, bar, bar.x - reach);
  const x = Math.max(0, bar.x - missing);
  const end = right || atEdge || unsure ? whole : bar.right;
  // Si la barra acaba en el borde derecho de la imagen, por ahí no se añade nada ni hay nada que adivinar.
  return { x, right: end, unknownEnd: atEdge ? !right : unsure || (right && rightMargin < image.width) };
}

/**
 * Lo que hay donde va el logo redondo del extremo izquierdo de la barra: en la fila del medio, en
 * los dos primeros altos y tras algo de amarillo, el primer tramo sin amarillo de al menos medio
 * alto. Si es azul en su mayor parte, es el logo ('blue'); si no, puede ser un icono del juego
 * pegado al recuadro que tapa el logo, blanco, gris o rojo, o el logo bajo un filtro cálido
 * ('other'). Las letras del título dejan huecos de menos de un cuarto. Lo que no es amarillo desde
 * el mismo comienzo no cuenta: así empieza también la barra junto al borde de un recuadro
 * translúcido, apagada y manchada por el JPEG, y junto a un logo cortado por el borde de la imagen.
 */
function logoAt(image: RgbaImage, bar: Bar): 'blue' | 'other' | 'none' {
  const height = bar.bottom - bar.y;
  const y = bar.y + (height >> 1);
  let yellow = false;
  let run = 0;
  let blue = 0;
  for (let x = bar.x; x < Math.min(image.width, bar.x + 2 * height); x++) {
    if (isBarYellow(image, x, y)) {
      yellow = true;
      run = 0;
      blue = 0;
    } else if (yellow) {
      run++;
      if (isLogoBlue(image, x, y)) {
        blue++;
      }

      if (run >= height / 2) {
        return blue >= run / 2 ? 'blue' : 'other';
      }
    }
  }

  return 'none';
}

// El azul del logo: (70, 90, 140) en la captura de ejemplo. Con un filtro frío o desaturado sigue
// unos 50 niveles más azul que rojo; con uno cálido fuerte baja de 30.
function isLogoBlue(image: RgbaImage, x: number, y: number): boolean {
  const i = (y * image.width + x) * 4;
  return image.data[i + 2]! - image.data[i]! >= MinLogoBlue;
}

/** La barra como se ve o, si se ve bastante más corta de lo que da su alto, lo que mediría entera. */
function fullWidth(bar: Bar): number {
  const height = bar.bottom - bar.y;
  return bar.right - bar.x >= MinVisibleRatio * height ? bar.right - bar.x : Math.round(BarRatio * height);
}

/**
 * Si la columna x, a la altura de la barra, cae fuera de la imagen o no tiene el brillo del margen
 * de la ventana. El amarillo que asome no cuenta: el JPEG y el escalado también manchan de amarillo
 * el margen junto a un extremo que no está tapado. Un recuadro que deje la barra igual de apagada
 * que el fondo no se ve aquí: si aún asoma algo de su color, lo ve isDimmed; si no, solo el logo
 * dice qué extremo está tapado.
 */
function isCovered(image: RgbaImage, bar: Bar, x: number): boolean {
  if (x < 0 || x >= image.width) {
    return true;
  }

  let covered = 0;
  let rows = 0;
  for (let y = bar.y; y < bar.bottom; y += StepY) {
    rows++;
    if (Math.abs(brightness(image, x, y) - bar.background) > MaxMarginShift) {
      covered++;
    }
  }

  return covered > rows / 2;
}

/** Si la columna x, a la altura de la barra, es la barra bajo un recuadro oscuro: más roja que azul. */
function isDimmed(image: RgbaImage, bar: Bar, x: number): boolean {
  if (x >= image.width) {
    return false;
  }

  let dimmed = 0;
  let rows = 0;
  for (let y = bar.y; y < bar.bottom; y += StepY) {
    const i = (y * image.width + x) * 4;
    rows++;
    if (image.data[i]! - image.data[i + 2]! >= MinDimmedYellow) {
      dimmed++;
    }
  }

  return dimmed > rows / 2;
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

  // La fila pegada a la barra sale mezclada con su amarillo si la captura se ha reducido.
  let y = bar.y - 2;
  while (y >= limit && rowIs(y, 0.8, (pixels, x, py) => brightness(pixels, x, py) <= bar.background + 7)) {
    y--;
  }

  // Entre el hueco y la franja queda una fila mezclada de los dos; en un JPEG reducido, unas pocas
  // que se llevan el color del juego.
  const isStrip: PixelTest = (pixels, x, py) => isGray(pixels, x, py, bar.background);
  const blendRows = Math.max(1, Math.round(height / 10));
  const gapTop = y;
  let stripBottom = y;
  while (gapTop - stripBottom < blendRows && stripBottom >= limit && !rowIs(stripBottom, 0.75, isStrip)) {
    stripBottom--;
  }

  y = stripBottom;
  const stripRows = Math.round(MaxStripHeight * height);
  while (y >= limit && stripBottom - y < stripRows && rowIs(y, 0.75, isStrip)) {
    y--;
  }

  return stripBottom - y >= 0.2 * height ? y + 1 : bar.y;
}

/**
 * Debajo de la barra, los paneles: gris algo más claro que el fondo y con una franja de color
 * arriba. Se baja mientras sigan apareciendo; el final del último es el final de la ficha.
 */
function panelsBottom(image: RgbaImage, bar: Bar, end: number): number {
  const height = bar.bottom - bar.y;
  let lastPanel = -1;

  for (let y = bar.bottom; y < end; y++) {
    if (share(image, bar.x, bar.right - 1, y, (pixels, x, py) => isPanel(pixels, x, py, bar.background)) >= 0.35) {
      lastPanel = y;
    } else if (lastPanel < 0 ? y - bar.bottom > 2 * height : y - lastPanel > MaxPanelGap * height) {
      break;
    }
  }

  // Sin paneles a la vista, lo que mide la ficha de ejemplo con ese ancho de barra, con margen. Si
  // solo se ve la franja de color del primero, un filtro muy fuerte ha dejado su gris igual que el
  // fondo: tampoco se sabe dónde acaban.
  return lastPanel - bar.bottom < height ? Math.min(end, bar.y + Math.ceil(0.4 * (bar.right - bar.x))) : lastPanel + 1;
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
function isPanel(image: RgbaImage, x: number, y: number, background: number): boolean {
  const i = (y * image.width + x) * 4;
  const { data } = image;
  const red = data[i]!;
  const green = data[i + 1]!;
  const blue = data[i + 2]!;
  return isGray(image, x, y, background) || (Math.max(red, green, blue) - Math.min(red, green, blue) >= 100 && luma(red, green, blue) >= 60);
}

// El gris neutro de los paneles y de la franja del título: unos 12 niveles más claro que el fondo
// en la captura de ejemplo (30 y 32 sobre 18). Con un filtro del juego quedan entre 7 y 14.
function isGray(image: RgbaImage, x: number, y: number, background: number): boolean {
  const i = (y * image.width + x) * 4;
  const { data } = image;
  const red = data[i]!;
  const green = data[i + 1]!;
  const blue = data[i + 2]!;
  const value = luma(red, green, blue);
  return Math.max(red, green, blue) - Math.min(red, green, blue) <= 12 && value >= background + 6 && value <= background + 27;
}

function brightness(image: RgbaImage, x: number, y: number): number {
  const i = (y * image.width + x) * 4;
  return luma(image.data[i]!, image.data[i + 1]!, image.data[i + 2]!);
}

/** Brillo de un píxel, con los pesos de BT.601 en enteros. */
function luma(red: number, green: number, blue: number): number {
  return (blue * 29 + green * 150 + red * 77) >> 8;
}
