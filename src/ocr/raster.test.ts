import { describe, expect, it } from 'vitest';
import { Box } from '../core/ocr/ocrPage';
import { RgbaImage } from '../core/ocr/rgbaImage';
import { cropImage, shrinkImage } from './raster';

// Cada píxel lleva su posición: rojo = x, verde = y.
function numbered(width: number, height: number): RgbaImage {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      data.set([x, y, 0, 255], (y * width + x) * 4);
    }
  }

  return new RgbaImage(width, height, data);
}

function positions(image: RgbaImage): string[] {
  const out: string[] = [];
  for (let i = 0; i < image.data.length; i += 4) {
    out.push(`${image.data[i]},${image.data[i + 1]}`);
  }

  return out;
}

describe('cropImage', () => {
  it('copies the pixels of the box', () => {
    const crop = cropImage(numbered(5, 4), new Box(1, 2, 3, 2));

    expect([crop.width, crop.height]).toEqual([3, 2]);
    expect(positions(crop)).toEqual(['1,2', '2,2', '3,2', '1,3', '2,3', '3,3']);
  });

  it('rounds a fractional box outwards', () => {
    const crop = cropImage(numbered(5, 4), new Box(1.5, 0.2, 1, 1));

    expect(positions(crop)).toEqual(['1,0', '2,0', '1,1', '2,1']);
  });

  it('leaves out what sticks out of the image', () => {
    const crop = cropImage(numbered(5, 4), new Box(-3, 2, 5, 10));

    expect([crop.width, crop.height]).toEqual([2, 2]);
    expect(positions(crop)).toEqual(['0,2', '1,2', '0,3', '1,3']);
  });
});

describe('shrinkImage', () => {
  it('averages the pixels that fall in each one', () => {
    const image = new RgbaImage(4, 2, Uint8ClampedArray.from([0, 0, 0, 255, 100, 0, 0, 255, 8, 8, 8, 255, 8, 8, 8, 255, 200, 0, 0, 255, 100, 0, 0, 255, 8, 8, 8, 255, 8, 8, 8, 255]));

    const small = shrinkImage(image, 2, 1);

    expect([...small.data]).toEqual([100, 0, 0, 255, 8, 8, 8, 255]);
  });

  it('shares the pixels on the edge between both sides', () => {
    // De tres a dos: el del medio pone la mitad en cada uno.
    const image = new RgbaImage(3, 1, Uint8ClampedArray.from([0, 0, 0, 255, 90, 90, 90, 255, 180, 180, 180, 255]));

    expect([...shrinkImage(image, 2, 1).data]).toEqual([30, 30, 30, 255, 150, 150, 150, 255]);
  });
});
