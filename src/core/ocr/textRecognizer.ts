import type { Composite } from './composite';
import type { Box, OcrPage } from './ocrPage';
import type { RgbaImage } from './rgbaImage';

/**
 * Cómo se prepara la imagen antes del OCR. La ficha del MDC es texto claro sobre fondo
 * oscuro, y los motores de OCR leen mejor texto oscuro sobre fondo claro.
 */
export const ImagePreparation = {
  HighContrast: 'highContrast',
  Original: 'original',
} as const;

export type ImagePreparation = (typeof ImagePreparation)[keyof typeof ImagePreparation];

/** Una sola línea leída en un recuadro. La confianza va de 0 a 100. */
export interface OcrLine {
  readonly text: string;
  readonly confidence: number;
}

export interface TextRecognizer {
  /**
   * Lee la imagen entera. Las líneas con el centro por encima de headerBottom no se leen: son el
   * título de la ventana y la barra amarilla, que no llevan ningún dato de la ficha.
   */
  recognize(image: RgbaImage, preparation: ImagePreparation, signal?: AbortSignal, headerBottom?: number): Promise<OcrPage>;

  /**
   * Monta la imagen compuesta con trozos de image, la lee en alto contraste y devuelve las
   * palabras con posiciones dentro de la composición.
   */
  recognizeComposite(image: RgbaImage, composite: Composite, signal?: AbortSignal): Promise<OcrPage>;

  /** Lee el recuadro area como una sola línea, sin más caracteres que los de alphabet. */
  recognizeLine(image: RgbaImage, area: Box, alphabet: string, signal?: AbortSignal): Promise<OcrLine>;
}
