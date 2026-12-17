import { describe, expect, it } from 'vitest';
import { CaptureSource, InvalidCaptureException } from './captureSource';

function pngHeader(width: number, height: number): Uint8Array<ArrayBuffer> {
  const data = new Uint8Array(40);
  data.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const view = new DataView(data.buffer);
  view.setInt32(16, width);
  view.setInt32(20, height);
  return data;
}

describe('CaptureSource', () => {
  it.each([
    [1185, 433],
    [3840, 2160],
  ])('accepts the size of a normal capture (%i x %i)', (width, height) => {
    expect(() => CaptureSource.checkSize(width, height)).not.toThrow();
  });

  it.each([
    [10_000, 10],
    [7_000, 7_000],
    [0, 100],
  ])('rejects huge or very elongated images (%i x %i)', (width, height) => {
    expect(() => CaptureSource.checkSize(width, height)).toThrow(InvalidCaptureException);
  });

  it.each([
    ['ficha.png', true],
    ['ficha.JPG', true],
    ['ficha.webp', true],
    ['ficha.tiff', false],
    ['ficha.txt', false],
  ])('knows which files it can open (%s)', (name, supported) => {
    expect(CaptureSource.isSupportedFile(name)).toBe(supported);
  });

  it.each([
    ['image/png', true],
    ['image/jpeg', true],
    ['IMAGE/WEBP', true],
    ['image/tiff', false],
    ['image/svg+xml', false],
    ['', false],
  ])('knows which types it can open (%j)', (type, supported) => {
    expect(CaptureSource.isSupportedType(type)).toBe(supported);
  });

  it('explains when a file is not an image', async () => {
    const file = new File(['hola'], 'notas.txt', { type: 'text/plain' });

    await expect(CaptureSource.checkFile(file)).rejects.toThrow('PNG, JPG, BMP, GIF o WEBP');
  });

  it('accepts a dropped webp without type by its name', async () => {
    const data = new Uint8Array(40);
    data.set([...'RIFF'].map((c) => c.charCodeAt(0)));
    data.set([...'WEBPVP8L'].map((c) => c.charCodeAt(0)), 8);
    new DataView(data.buffer).setUint32(21, (1185 - 1) | ((433 - 1) << 14), true);

    await expect(CaptureSource.checkFile(new File([data], 'ficha.webp'))).resolves.toBeUndefined();
  });

  it('checks a capture by its header', async () => {
    await expect(CaptureSource.check(new Blob([pngHeader(1185, 460)]))).resolves.toBeUndefined();
    await expect(CaptureSource.check(new Blob([pngHeader(30_000, 400)]))).rejects.toThrow(
      'Esa imagen es demasiado grande o alargada para ser una ficha. Recorta solo la ventana del MDC.',
    );
    await expect(CaptureSource.check(new Blob(['no es una imagen, aunque lo parezca por el tamaño']))).rejects.toThrow(
      'Esa imagen no se puede leer. Prueba con una captura en PNG o JPG.',
    );
  });

  it('rejects more than 20 MB before reading it', async () => {
    const big = new Blob([pngHeader(1185, 460), new Uint8Array(CaptureSource.maxBytes)]);

    await expect(CaptureSource.check(big)).rejects.toThrow('La imagen pasa de 20 MB. Recorta solo la ficha y vuelve a probar.');
  });
});
