import { describe, expect, it } from 'vitest';
import { Box } from '../core/ocr/ocrPage';
import { RgbaImage } from '../core/ocr/rgbaImage';
import { FacePhoto } from './facePhoto';

const photoWidth = 230;

/**
 * Como SampleCapture de escritorio: las medidas de la ficha simulada (1185x433), fondo oscuro
 * del MDC, la franja clara de la cabecera y un rectángulo claro donde va la foto, apoyado sobre
 * el nombre.
 */
function sampleCapture(photoHeight = 230): RgbaImage {
  const width = 1185;
  const height = 433;
  const photoTop = 360 - photoHeight;
  const headerTop = photoTop - 30 - 57;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const inPhoto = x >= 88 && x < 88 + photoWidth && y >= photoTop && y < 360;
      const inHeader = y >= headerTop && y < headerTop + 57;
      const i = (y * width + x) * 4;
      data.fill(inPhoto || inHeader ? 200 : 30, i, i + 3);
      data[i + 3] = 255;
    }
  }

  return new RgbaImage(width, height, data);
}

// Donde FichaReader pone la foto de la ficha simulada (la de MdcCapture, con «Iker Soto»): un
// cuadrado apoyado sobre el nombre. Va escrita para que la prueba sea solo del recorte.
const estimate = new Box(61, 69, 286, 286);

describe('FacePhoto', () => {
  it('takes the photo of the ficha from the capture', () => {
    const photo = FacePhoto.crop(sampleCapture(), estimate);

    expect(photo).not.toBeNull();
    expect(photo!.width).toBeGreaterThanOrEqual(150);
    expect(photo!.width).toBeLessThanOrEqual(260);
  });

  it('keeps the whole photo when it is taller than wide', () => {
    const photo = FacePhoto.crop(sampleCapture(310), estimate)!;

    expect([photo.width, photo.height]).toEqual([photoWidth, 310]);
    expect(photo.data[0]).toBe(200);
  });

  it('crops the estimate as is when nothing stands out', () => {
    const plain = new RgbaImage(1185, 433, new Uint8ClampedArray(1185 * 433 * 4).fill(30));

    const photo = FacePhoto.crop(plain, estimate)!;

    expect([photo.width, photo.height]).toEqual([estimate.width, estimate.height]);
  });

  it('has no photo when the estimate falls outside the capture', () => {
    expect(FacePhoto.crop(sampleCapture(), new Box(2000, 69, 286, 286))).toBeNull();
  });
});
