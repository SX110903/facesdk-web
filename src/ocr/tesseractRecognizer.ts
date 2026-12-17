import { OEM, createWorker, type Block, type RecognizeOptions, type WorkerOptions } from 'tesseract.js';
import type { Composite } from '../core/ocr/composite';
import { Box, OcrPage, OcrWord } from '../core/ocr/ocrPage';
import type { RgbaImage } from '../core/ocr/rgbaImage';
import { ImagePreparation, type OcrLine, type TextRecognizer } from '../core/ocr/textRecognizer';
import { prepareComposite, prepareLine, preparePage, type PreparedImage } from './prepare';
import type { Resize } from './raster';

/** Una palabra tal como la da Tesseract, en píxeles de la imagen que se le pasó. */
export interface WorkerWord {
  readonly text: string;
  readonly confidence: number;
  readonly bbox: { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number };
}

/** Lo que el reconocedor usa de un worker de tesseract.js. */
export interface OcrWorker {
  recognize(image: Uint8Array, parameters: Readonly<Record<string, string>>): Promise<readonly WorkerWord[]>;
  terminate(): Promise<void>;
}

/** Lo que cambia entre el navegador y Node. */
export interface TesseractDeps {
  /** Un worker con el modelo de español ya cargado. */
  readonly createWorker: () => Promise<OcrWorker>;
  readonly resize: Resize;
}

/** Cómo le decimos a Tesseract que está repartido el texto. */
export const PageSegmentation = {
  /** Que lo averigüe Tesseract: columnas, bloques y renglones. */
  Automatic: '3',
  /** Un bloque de texto en renglones, como la imagen compuesta. */
  SingleBlock: '6',
  /** Una sola línea, como el código releído en su recuadro. */
  SingleLine: '7',
  /** Texto suelto por toda la imagen, como la ficha. */
  SparseText: '11',
} as const;

// Las imágenes llegan sin resolución: 70 es lo que asume Tesseract en ese caso y lo que fija
// escritorio. debug_file calla los avisos que Tesseract escribiría en la consola. La ficha no
// lleva nunca «$», y es lo que Tesseract lee en la almohadilla de un código pequeño; sin él lee
// H, + o *, que OcrValues sí reconoce (en el corpus, el doble de códigos bien leídos).
const CommonParameters = { user_defined_dpi: '70', debug_file: '/dev/null', tessedit_char_blacklist: '$' };

/**
 * El OCR de Tai sobre Tesseract (tesseract.js). Las lecturas pasan de una en una por el worker,
 * como en escritorio con el semáforo, así que se puede compartir una instancia.
 */
export class TesseractRecognizer implements TextRecognizer {
  private worker: Promise<OcrWorker> | null = null;
  private turn: Promise<unknown> = Promise.resolve();

  constructor(private readonly deps: TesseractDeps) {}

  /** Arranca el worker y carga el modelo sin esperar a la primera lectura. */
  async warmUp(): Promise<void> {
    await this.currentWorker();
  }

  async recognize(image: RgbaImage, preparation: ImagePreparation, signal?: AbortSignal): Promise<OcrPage> {
    signal?.throwIfAborted();
    // La pasada con la imagen original solo se hace si la primera no lo leyó todo, así que se
    // segmenta de otra forma: con texto suelto, Tesseract se salta filas enteras de las capturas
    // reducidas (la vista previa de Discord) que el análisis completo sí encuentra.
    const segmentation = preparation === ImagePreparation.HighContrast ? PageSegmentation.SparseText : PageSegmentation.Automatic;
    return this.readPage(await preparePage(image, preparation, this.deps.resize), segmentation, signal);
  }

  async recognizeComposite(image: RgbaImage, composite: Composite, signal?: AbortSignal): Promise<OcrPage> {
    signal?.throwIfAborted();
    return this.readPage(await prepareComposite(image, composite, this.deps.resize), PageSegmentation.SingleBlock, signal);
  }

  async recognizeLine(image: RgbaImage, area: Box, alphabet: string, signal?: AbortSignal): Promise<OcrLine> {
    signal?.throwIfAborted();
    const prepared = await prepareLine(image, area, this.deps.resize);
    const words = await this.run(
      prepared,
      { tessedit_pageseg_mode: PageSegmentation.SingleLine, tessedit_char_whitelist: alphabet },
      signal,
    );

    return {
      text: words.map((w) => w.text.trim()).join(' ').trim(),
      confidence: words.length === 0 ? 0 : words.reduce((sum, w) => sum + w.confidence, 0) / words.length,
    };
  }

  async terminate(): Promise<void> {
    const starting = this.worker;
    this.worker = null;
    const worker = await starting?.catch(() => null);
    await worker?.terminate();
  }

  private async readPage(prepared: PreparedImage, segmentation: string, signal?: AbortSignal): Promise<OcrPage> {
    const words = await this.run(prepared, { tessedit_pageseg_mode: segmentation }, signal);
    const { scale } = prepared;
    const unscaled = words.map(
      ({ text, confidence, bbox }) =>
        new OcrWord(text.trim(), new Box(bbox.x0 / scale, bbox.y0 / scale, (bbox.x1 - bbox.x0) / scale, (bbox.y1 - bbox.y0) / scale), confidence),
    );

    return new OcrPage(unscaled, prepared.pageWidth, prepared.pageHeight);
  }

  private run(prepared: PreparedImage, parameters: Record<string, string>, signal?: AbortSignal): Promise<readonly WorkerWord[]> {
    const result = this.turn.then(async () => {
      // Lo que se canceló mientras esperaba turno ya no llega al worker.
      signal?.throwIfAborted();
      const starting = this.currentWorker();
      const worker = await starting;
      try {
        return await worker.recognize(toPgm(prepared), { ...CommonParameters, ...parameters });
      } catch (error) {
        // Un worker que falla puede haberse quedado sin memoria: la siguiente lectura usa otro.
        if (this.worker === starting) {
          this.worker = null;
          void worker.terminate().catch(() => {});
        }

        throw asError(error);
      }
    });

    this.turn = result.catch(() => {});
    return result;
  }

  private currentWorker(): Promise<OcrWorker> {
    if (this.worker === null) {
      const starting = this.deps.createWorker().catch((error: unknown) => {
        if (this.worker === starting) {
          this.worker = null;
        }

        throw asError(error);
      });
      this.worker = starting;
    }

    return this.worker;
  }
}

/**
 * Gris de 8 bits en PGM: Leptonica lo lee sin descomprimir nada, así que no se pierde tiempo
 * codificando un PNG que el worker tendría que volver a decodificar.
 */
export function toPgm(image: PreparedImage): Uint8Array {
  const header = new TextEncoder().encode(`P5\n${image.width} ${image.height}\n255\n`);
  const pgm = new Uint8Array(header.length + image.gray.length);
  pgm.set(header);
  pgm.set(image.gray, header.length);
  return pgm;
}

/**
 * Un worker de tesseract.js con spa.traineddata y solo el motor LSTM, como en escritorio. En el
 * navegador las rutas apuntan a /ocr/; en Node, langPath es la carpeta public/ocr.
 */
export function createTesseractWorker(options: Partial<WorkerOptions>): Promise<OcrWorker> {
  return new Promise((resolve, reject) => {
    // Si el modelo no carga, tesseract.js no rechaza createWorker: avisa por errorHandler y se
    // queda esperando. ponytail: ese worker a medio cargar no se puede cerrar; solo pasa sin red.
    createWorker('spa', OEM.LSTM_ONLY, { gzip: false, cacheMethod: 'none', ...options, errorHandler: reject }).then(
      (worker) =>
        resolve({
          async recognize(image, parameters) {
            // tesseract.js pasa a Tesseract los parámetros que no son suyos; sus tipos solo declaran los suyos.
            const options = parameters as unknown as Partial<RecognizeOptions>;
            const { data } = await worker.recognize(image as unknown as Buffer, options, { text: false, blocks: true });
            return wordsOf(data.blocks);
          },
          async terminate() {
            await worker.terminate();
          },
        }),
      reject,
    );
  });
}

function wordsOf(blocks: readonly Block[] | null): WorkerWord[] {
  return (blocks ?? []).flatMap((block) =>
    block.paragraphs.flatMap((paragraph) => paragraph.lines.flatMap((line) => line.words)),
  );
}

// tesseract.js rechaza con el texto del error, no con un Error.
function asError(error: unknown): Error {
  return error instanceof Error ? error : new Error(String(error));
}
