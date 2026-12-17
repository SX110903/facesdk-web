import { ImageHeader, type ImageSize } from './imageHeader';

export class InvalidCaptureException extends Error {
  override readonly name = 'InvalidCaptureException';
}

// Una ficha entera a 4K ronda los 8 megapíxeles; esto deja margen de sobra.
const MaxPixels = 40_000_000;
const MaxAspectRatio = 20;

const Types = ['image/png', 'image/jpeg', 'image/bmp', 'image/gif', 'image/webp'];

const TooBig = 'La imagen pasa de 20 MB. Recorta solo la ficha y vuelve a probar.';
const Unreadable = 'Esa imagen no se puede leer. Prueba con una captura en PNG o JPG.';

/** Qué imágenes acepta Tai y con qué límites, vengan de un archivo, de arrastrar o del portapapeles. */
export class CaptureSource {
  static readonly maxBytes = 20 * 1024 * 1024;

  /** Para el accept del selector de archivos. */
  static readonly extensions: readonly string[] = ['.png', '.jpg', '.jpeg', '.bmp', '.gif', '.webp'];

  static readonly notAnImage = 'Ese archivo no es una imagen que Tai sepa leer (PNG, JPG, BMP, GIF o WEBP).';

  static readonly unreadable = Unreadable;

  static isSupportedType(type: string): boolean {
    return Types.includes(type.toLowerCase());
  }

  static isSupportedFile(name: string): boolean {
    const dot = name.lastIndexOf('.');
    return dot >= 0 && CaptureSource.extensions.includes(name.slice(dot).toLowerCase());
  }

  /**
   * Como check, pero antes mira que sea una imagen. Algunos sistemas no dan tipo a un .webp
   * arrastrado, así que vale también la extensión del nombre.
   */
  static async checkFile(file: File): Promise<void> {
    if (!CaptureSource.isSupportedType(file.type) && !CaptureSource.isSupportedFile(file.name)) {
      throw new InvalidCaptureException(CaptureSource.notAnImage);
    }

    await CaptureSource.check(file);
  }

  /** Se mira el tamaño antes de nada: una imagen enorme o muy alargada no es una ficha. */
  static async check(blob: Blob): Promise<void> {
    if (blob.size > CaptureSource.maxBytes) {
      throw new InvalidCaptureException(TooBig);
    }

    const { width, height } = CaptureSource.sizeOf(new Uint8Array(await blob.arrayBuffer()));
    CaptureSource.checkSize(width, height);
  }

  static sizeOf(image: Uint8Array): ImageSize {
    const size = ImageHeader.tryReadSize(image);
    if (size === null) {
      throw new InvalidCaptureException(Unreadable);
    }

    return size;
  }

  static checkSize(width: number, height: number): void {
    if (
      width <= 0 ||
      height <= 0 ||
      width * height > MaxPixels ||
      Math.max(width, height) > MaxAspectRatio * Math.min(width, height)
    ) {
      throw new InvalidCaptureException(
        'Esa imagen es demasiado grande o alargada para ser una ficha. Recorta solo la ventana del MDC.',
      );
    }
  }
}
