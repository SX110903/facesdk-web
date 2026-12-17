import { describe, expect, it } from 'vitest';
import { Composite, CompositePiece } from '../../core/ocr/composite';
import { Box } from '../../core/ocr/ocrPage';
import { RgbaImage } from '../../core/ocr/rgbaImage';
import { compose, inkBounds } from './images';

type Rgb = readonly [number, number, number];

const Dark: Rgb = [30, 30, 30];
const White: Rgb = [240, 240, 240];
const Red: Rgb = [220, 40, 40];

function filled(width: number, height: number, color: Rgb): RgbaImage {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < data.length; i += 4) data.set([...color, 255], i);
  return new RgbaImage(width, height, data);
}

function paint(image: RgbaImage, x: number, y: number, w: number, h: number, color: Rgb): void {
  for (let row = y; row < y + h; row++) {
    for (let column = x; column < x + w; column++) image.data.set([...color, 255], (row * image.width + column) * 4);
  }
}

describe('compose', () => {
  it('leaves what sticks out of the capture as background', () => {
    // El caso de OcrImageTests, a escala 1 en vez de 3 y con una captura de prueba.
    const capture = filled(150, 100, Dark);
    paint(capture, 10, 10, 30, 20, White);
    paint(capture, 90, 60, 5, 5, Red);
    const stickingOut = new Composite(
      [
        new CompositePiece(new Box(-20, -10, 120, 80), new Box(0, 0, 120, 80)),
        new CompositePiece(new Box(-500, -500, 100, 100), new Box(0, 0, 100, 100)),
      ],
      120,
      80,
    );
    const inside = new Composite([new CompositePiece(new Box(0, 0, 100, 70), new Box(20, 10, 100, 70))], 120, 80);

    const composed = compose(capture, stickingOut);

    expect([composed.width, composed.height]).toEqual([120, 80]);
    expect(composed.data).toEqual(compose(capture, inside).data);
  });

  it('fits a value to its last ink group, without the red icon', () => {
    // Una fila de ByC: el icono rojo y, tras un hueco, un número de 6 x 10 px.
    const capture = filled(60, 20, Dark);
    paint(capture, 5, 5, 8, 10, Red);
    paint(capture, 40, 5, 6, 10, White);
    const composite = new Composite([new CompositePiece(new Box(0, 0, 60, 20), new Box(10, 0, 60, 20), true)], 80, 20);

    const composed = compose(capture, composite);

    // Pegado contra el borde izquierdo del destino, con un píxel de margen.
    const at = (x: number, y: number) => composed.data[(y * composed.width + x) * 4];
    expect([at(10, 10), at(11, 10), at(16, 10), at(17, 10)]).toEqual([30, 240, 240, 30]);
    expect([at(30, 10), at(51, 10)]).toEqual([30, 30]);
  });
});

describe('inkBounds', () => {
  it('keeps the line and drops the neighbour rows caught in the margin', () => {
    const capture = filled(100, 40, Dark);
    paint(capture, 10, 0, 60, 4, White);
    paint(capture, 20, 15, 50, 10, White);

    const bounds = inkBounds(capture, new Box(5, 2, 80, 30));

    expect(bounds).toEqual(new Box(20, 15, 50, 10));
  });

  it('is null without ink', () => {
    expect(inkBounds(filled(10, 10, Dark), new Box(0, 0, 10, 10))).toBeNull();
  });
});
