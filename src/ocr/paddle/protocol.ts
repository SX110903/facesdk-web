import type { FichaReading } from '../../core/fichas/fichaReading';
import type { Box } from '../../core/ocr/ocrPage';

/** Lo que la página pide al worker del OCR. La imagen viaja como RGBA sin cabecera. */
export type OcrRequest =
  | { readonly type: 'warmUp'; readonly id: number }
  | { readonly type: 'read'; readonly id: number; readonly width: number; readonly height: number; readonly data: ArrayBuffer }
  | { readonly type: 'cancel'; readonly id: number };

/**
 * Lo que contesta. Las clases llegan como datos sueltos: `area` es dónde estaba la ficha en la
 * captura (null si ya venía recortada) y `reading` hay que rehacerla con FichaReading.revive.
 */
export type OcrReply =
  | { readonly type: 'progress'; readonly loaded: number; readonly total: number }
  | { readonly type: 'done'; readonly id: number; readonly area?: Box | null; readonly reading?: FichaReading }
  | { readonly type: 'failed'; readonly id: number; readonly message: string; readonly unavailable: boolean };
