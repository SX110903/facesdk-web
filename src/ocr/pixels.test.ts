import { describe, expect, it } from 'vitest';
import { Box } from '../core/ocr/ocrPage';
import { RgbaImage } from '../core/ocr/rgbaImage';
import { Area, InkPad, blankImage, fill, lastInkGroup, toDarkTextOnLight, toGray } from './pixels';

const Background = [18, 18, 18, 255];
const Text = [235, 235, 235, 255];
const Red = [231, 76, 60, 255];

function imageOf(width: number, pixels: readonly (readonly number[])[]): RgbaImage {
  return new RgbaImage(width, pixels.length / width, new Uint8ClampedArray(pixels.flat()));
}

function paint(image: RgbaImage, left: number, right: number, color: readonly number[]): void {
  for (let y = 0; y < image.height; y++) {
    for (let x = left; x <= right; x++) {
      image.data.set(color, (y * image.width + x) * 4);
    }
  }
}

describe('toDarkTextOnLight', () => {
  it('turns the dark ficha into dark text on light and wipes the red', () => {
    const image = imageOf(4, [Background, Background, Text, Red]);

    expect([...toDarkTextOnLight(image)]).toEqual([237, 237, 20, 255]);
  });

  it('leaves a light image as it is', () => {
    const image = imageOf(3, [[250, 250, 250, 255], [250, 250, 250, 255], [10, 10, 10, 255]]);

    expect([...toDarkTextOnLight(image)]).toEqual([...toGray(image)]);
  });
});

describe('lastInkGroup', () => {
  it('keeps the number and leaves out the red icon and the gap before it', () => {
    const image = blankImage(40, 10);
    fill(image, Background);
    paint(image, 5, 9, Red);
    // Dos cifras separadas por dos columnas: menos que la quinta parte del alto, el mismo grupo.
    paint(image, 25, 28, Text);
    paint(image, 31, 33, Text);
    // Una mancha suelta lejos del número no es parte de él.
    paint(image, 15, 15, Text);

    expect(lastInkGroup(image, new Area(0, 0, 40, 10))).toEqual(new Area(25 - InkPad, 0 - InkPad, 9 + 2 * InkPad, 10 + 2 * InkPad));
  });

  it('an empty crop has no group', () => {
    const image = blankImage(20, 10);
    fill(image, Background);

    expect(lastInkGroup(image, new Area(2, 2, 10, 5))).toBeNull();
  });
});

describe('Area', () => {
  it('rounds like Math.Round in C#: halves go to the even number', () => {
    expect(Area.of(new Box(49.5, 50.5, 0.5, 1.5), 3)).toEqual(new Area(148, 152, 2, 4));
    expect(Area.of(new Box(10.4, 10.6, 2.5, 3.5), 1)).toEqual(new Area(10, 11, 2, 4));
  });

  it('within keeps at least the nearest edge', () => {
    expect(new Area(-30, 5, 10, 10).within(100, 50)).toEqual(new Area(0, 5, 1, 10));
    expect(new Area(90, 45, 30, 30).within(100, 50)).toEqual(new Area(90, 45, 10, 5));
  });
});
