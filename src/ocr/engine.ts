import type { TextRecognizer } from '../core/ocr/textRecognizer';
import { resizeInBrowser } from './raster';
import { TesseractRecognizer, createTesseractWorker } from './tesseractRecognizer';

/** El OCR no carga: el mensaje es el que se enseña, y cause, lo que falló de verdad. */
export class OcrUnavailableException extends Error {
  override readonly name = 'OcrUnavailableException';

  constructor(options?: ErrorOptions) {
    super(
      'No se ha podido cargar el OCR que lleva Tai dentro. Recarga la página y, si sigue pasando, abre un issue con el informe de diagnóstico.',
      options,
    );
  }
}

let engine: Promise<TextRecognizer> | null = null;
let status = 'sin cargar';

/**
 * El OCR de la página, uno para todas las lecturas. La primera llamada descarga el worker, el
 * núcleo y el modelo de /ocr/; si falla, la siguiente vuelve a intentarlo.
 */
export function getEngine(): Promise<TextRecognizer> {
  if (engine === null) {
    status = 'cargando';
    const base = import.meta.env.BASE_URL;
    const recognizer = new TesseractRecognizer({
      createWorker: () =>
        createTesseractWorker({
          workerPath: `${base}ocr/worker.min.js`,
          // Una carpeta: tesseract.js elige el núcleo según el SIMD del navegador.
          corePath: `${base}ocr`,
          langPath: `${base}ocr`,
          // Mismo origen sin blob: para que la CSP no tenga que permitirlo.
          workerBlobURL: false,
        }),
      resize: resizeInBrowser,
    });

    engine = recognizer.warmUp().then(
      () => {
        status = 'listo';
        return recognizer;
      },
      (error: unknown) => {
        engine = null;
        status = 'no disponible. ' + rootMessage(error);
        throw new OcrUnavailableException({ cause: error });
      },
    );
  }

  return engine;
}

/** Empieza a cargar el OCR mientras el usuario busca la captura. */
export function warmUpEngine(): void {
  getEngine().catch(() => {});
}

/** Para el informe de diagnóstico: listo, cargando o por qué no está. */
export function engineStatus(): string {
  return status;
}

function rootMessage(error: unknown): string {
  let root = error;
  while (root instanceof Error && root.cause !== undefined) {
    root = root.cause;
  }

  return root instanceof Error ? root.message : String(root);
}
