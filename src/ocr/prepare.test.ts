import { beforeAll, describe, expect, it } from 'vitest';
import { loadRgba, resizeInNode } from '../../bench/nodeOcr';
import { Composite, CompositePiece } from '../core/ocr/composite';
import { Box } from '../core/ocr/ocrPage';
import { RgbaImage } from '../core/ocr/rgbaImage';
import { Area, blankImage, fill } from './pixels';
import { LineHeight, pageScale, prepareComposite, prepareLine, type PreparedImage } from './prepare';

// De la imagen que se le da a Tesseract depende cada dato leído: un píxel distinto en un número
// pequeño cambia la lectura. Para ir más rápido solo se amplía lo que hace falta; aquí se
// comprueba que sale exactamente lo mismo que ampliándolo todo de una vez.

// bench/corpus/ficha-ejemplo.png mide 1185 x 460.
const Page = new Box(0, 0, 1185, 460);
const Corner = new Box(0, 0, 8, 8);

let capture: RgbaImage;

beforeAll(async () => {
  capture = await loadRgba('bench/corpus/ficha-ejemplo.png');
});

function cut(image: PreparedImage, box: Box): number[] {
  const area = Area.of(box, image.scale);
  const values: number[] = [];
  for (let y = area.y; y < area.y + area.height; y++) {
    values.push(...image.gray.subarray(y * image.width + area.x, y * image.width + area.x + area.width));
  }

  return values;
}

describe('pageScale', () => {
  it.each([
    [1185, 460, 2400 / 1185],
    [889, 345, 2400 / 889],
    [600, 230, 3],
    [1778, 690, 2400 / 1778],
    [3840, 2160, 1],
    [7000, 5000, 6000 / 7000],
  ])('scales a %i x %i capture by %f', (width, height, scale) => {
    expect(pageScale(width, height)).toBeCloseTo(scale, 6);
  });
});

describe('prepareComposite', () => {
  it('a composite does not depend on how the capture is cut', async () => {
    const quarters = [new Box(0, 0, 500, 200), new Box(500, 0, 685, 200), new Box(0, 200, 500, 260), new Box(500, 200, 685, 260)];

    const whole = await prepareComposite(capture, new Composite([new CompositePiece(Page, Page)], Page.width, Page.height), resizeInNode);
    const inQuarters = await prepareComposite(
      capture,
      new Composite(quarters.map((q) => new CompositePiece(q, q)), Page.width, Page.height),
      resizeInNode,
    );

    // El canvas de Skia redondea distinto algún píxel según el tamaño del destino, como mucho en
    // un nivel de gris; cortar por trozos no puede cambiar nada más.
    expect([inQuarters.width, inQuarters.height]).toEqual([whole.width, whole.height]);
    const largest = whole.gray.reduce((max, value, i) => Math.max(max, Math.abs(value - inQuarters.gray[i]!)), 0);
    expect(largest, 'La composición cambia según en cuántos trozos se corte la captura.').toBeLessThanOrEqual(1);
  });

  it('the number of a row is cut out the same when only its piece is enlarged', async () => {
    // El 6 de «Nº de arrestos», con el borde izquierdo del recorte partiéndolo por la mitad: así
    // el margen que se deja alrededor del número cae fuera del recorte.
    const number = new CompositePiece(new Box(1068, 386, 20, 22), new Box(1220, 100, 20, 22), true);
    const around = new Box(1210, 90, 40, 42);

    const withEverything = await prepareComposite(capture, new Composite([new CompositePiece(Page, Page), number], 1300, Page.height), resizeInNode);
    const withItsPieceOnly = await prepareComposite(capture, new Composite([new CompositePiece(Corner, Corner), number], 1300, Page.height), resizeInNode);

    const expected = cut(withEverything, around);
    expect(new Set(expected).size, 'En el recorte tendría que estar el número.').toBeGreaterThan(2);
    expect(cut(withItsPieceOnly, around)).toEqual(expected);
  });

  it('what sticks out of the capture is left as background', async () => {
    const stickingOut = new Composite(
      [
        new CompositePiece(new Box(-20, -10, 120, 80), new Box(0, 0, 120, 80)),
        new CompositePiece(new Box(-500, -500, 100, 100), new Box(0, 0, 100, 100)),
      ],
      120,
      80,
    );
    const inside = new Composite([new CompositePiece(new Box(0, 0, 100, 70), new Box(20, 10, 100, 70))], 120, 80);

    const composed = await prepareComposite(capture, stickingOut, resizeInNode);

    expect([composed.width, composed.height]).toEqual([360, 240]);
    expect(Buffer.compare(composed.gray, (await prepareComposite(capture, inside, resizeInNode)).gray)).toBe(0);
  });
});

describe('prepareLine', () => {
  it('enlarges the line to the reading height, dark on light and with a white margin', async () => {
    // El código de la tabla, «#PLMX», con su margen.
    const line = await prepareLine(capture, new Box(1020, 180, 60, 20), resizeInNode);

    const pad = (line.height - Math.round(20 * line.scale)) / 2;
    expect(Math.round(20 * line.scale)).toBe(LineHeight);
    expect(pad).toBeGreaterThan(0);
    expect(line.gray.subarray(0, line.width).every((v) => v === 255)).toBe(true);
    const mean = line.gray.reduce((sum, v) => sum + v, 0) / line.gray.length;
    expect(mean).toBeGreaterThan(160);
    expect(Math.min(...line.gray)).toBeLessThan(60);
  });

  it('turns a light digit dark even when it fills most of its box', async () => {
    // Un «1» claro sobre el fondo de la ficha, con el recuadro de la palabra casi ajustado al trazo.
    const image = blankImage(40, 30);
    fill(image, [18, 18, 18, 255]);
    for (let y = 8; y < 23; y++) {
      for (let x = 18; x < 23; x++) {
        image.data.set([235, 235, 235, 255], (y * image.width + x) * 4);
      }
    }

    const line = await prepareLine(image, new Box(17, 7, 7, 17), resizeInNode);

    expect(line.gray[Math.trunc(line.height / 2) * line.width + Math.trunc(line.width / 2)]).toBeLessThan(60);
  });
});
