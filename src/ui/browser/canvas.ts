import type { RgbaImage } from '../../core/ocr/rgbaImage';

/** Pinta los píxeles en el canvas, que pasa a medir lo mismo que la imagen. */
export function paintImage(canvas: HTMLCanvasElement, image: RgbaImage): void {
  canvas.width = image.width;
  canvas.height = image.height;
  const context = canvas.getContext('2d');
  if (context === null) {
    return;
  }

  const pixels = context.createImageData(image.width, image.height);
  pixels.data.set(image.data);
  context.putImageData(pixels, 0, 0);
}

/** La foto del informe como data URL, para la hoja. */
export function photoUrl(photo: RgbaImage): string {
  const canvas = document.createElement('canvas');
  paintImage(canvas, photo);
  return canvas.toDataURL('image/png');
}
