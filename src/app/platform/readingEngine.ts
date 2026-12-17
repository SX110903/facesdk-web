import type { FichaReading } from '../../core/fichas/fichaReading';
import type { Box } from '../../core/ocr/ocrPage';
import type { RgbaImage } from '../../core/ocr/rgbaImage';

/** Lo que devuelve el motor de una captura: dónde estaba la ficha y lo que se ha leído en ella. */
export interface CaptureRead {
  /** Null si no apareció la barra de la ficha y se leyó la captura entera. */
  readonly area: Box | null;
  /** Con los recuadros en coordenadas de la ficha recortada: sumando area.x y area.y caen en la captura. */
  readonly reading: FichaReading;
}

/** El OCR que lleva Tai, como lo ven los modelos. En la página es el de src/ocr/engine.ts. */
export interface ReadingEngine {
  read(image: RgbaImage, signal?: AbortSignal): Promise<CaptureRead>;

  /** Carga el OCR antes de la primera lectura. */
  warmUp(): Promise<void>;

  /** La descarga de la primera visita, de 0 a 1. Devuelve cómo dejar de escuchar. */
  onProgress(listener: (fraction: number) => void): () => void;

  /** Para el informe de diagnóstico: «sin cargar», «cargando», «listo»… */
  status(): string;
}

/** El nombre del error con el que el motor avisa de que no carga. Su mensaje ya está escrito para el usuario. */
export const engineUnavailable = 'OcrUnavailableException';
