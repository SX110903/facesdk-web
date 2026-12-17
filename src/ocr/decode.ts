import { RgbaImage } from '../core/ocr/rgbaImage';
import { CaptureSource, InvalidCaptureException } from './captureSource';

export { cropImage } from './raster';

/**
 * Los píxeles de una captura, en RGBA y opacos. Antes de descodificar se comprueban los límites
 * de CaptureSource, así que una imagen enorme no llega a ocupar memoria.
 */
export async function decodeImage(blob: Blob): Promise<RgbaImage> {
  await CaptureSource.check(blob);

  let bitmap: ImageBitmap;
  try {
    // Sin gestión de color: el OCR quiere los valores tal como están en el archivo.
    bitmap = await createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  } catch (error) {
    throw new InvalidCaptureException(CaptureSource.unreadable, { cause: error });
  }

  try {
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const context = canvas.getContext('2d', { willReadFrequently: true })!;
    context.drawImage(bitmap, 0, 0);
    const { data } = context.getImageData(0, 0, bitmap.width, bitmap.height);

    // Límite conocido: un píxel transparente llega negro (el canvas no guarda su color). Escritorio
    // lee el color de los PNG del portapapeles que vienen con alfa 0; aquí haría falta otro decodificador.
    for (let i = 3; i < data.length; i += 4) {
      data[i] = 255;
    }

    return new RgbaImage(bitmap.width, bitmap.height, data);
  } finally {
    bitmap.close();
  }
}
