import type { Composite } from '../../core/ocr/composite';
import { Box, OcrPage, OcrWord } from '../../core/ocr/ocrPage';
import type { RgbaImage } from '../../core/ocr/rgbaImage';
import { ImagePreparation, type OcrLine, type TextRecognizer } from '../../core/ocr/textRecognizer';
import { areaOf, compose, crop, inkBounds, toDarkTextOnLight } from './images';
import { decodeLine, findTextBoxes, mean, splitWords, type LineChar } from './postprocess';

/** Lo que se usa de una sesión de ONNX Runtime: una entrada float32 y su única salida. */
export type ModelRun = (
  input: Float32Array,
  dims: readonly number[],
) => Promise<{ readonly data: Float32Array; readonly dims: readonly number[] }>;

export type PaddleModel = 'detector' | 'recognizer';

export interface PaddleDeps {
  /** Abre un modelo: con onnxruntime-node en el banco y con onnxruntime-web en el navegador. */
  readonly createSession: (model: PaddleModel) => Promise<ModelRun>;
  /** Escala con interpolación bilineal, la de cv2.resize con la que se entrenaron los modelos. */
  readonly resize: (image: RgbaImage, width: number, height: number) => RgbaImage;
  /** El diccionario del reconocedor en el orden de sus salidas: el character_dict de su inference.yml. */
  readonly characters: readonly string[];
}

interface TextLine {
  readonly box: Box;
  readonly chars: readonly LineChar[];
}

// Los valores de PP-OCRv5: los inference.yml de los modelos y la tubería de PaddleOCR.
const DetectionMean = [0.485, 0.456, 0.406];
const DetectionStd = [0.229, 0.224, 0.225];
const RecognitionMean = [0.5, 0.5, 0.5];
const RecognitionStd = [0.5, 0.5, 0.5];

// Se detecta a la resolución de la imagen, como PP-OCRv5: solo se amplía si el lado corto no llega
// a 64 px y se reduce si el largo pasa de 4000. Ampliar la ficha a 1200 o 1600 px de ancho no
// acertó más en el banco y encarecía la detección.
const MinDetectionSide = 64;
const MaxDetectionSide = 4000;
const LineHeight = 48;
const MaxLineWidth = 3200;

// PaddleOCR rellena cada línea hasta 320 px de ancho. En la ficha casi todas son más cortas (un
// "0", "Edad") y sin ese relleno el reconocedor tarda un 45 % menos y acierta igual o con más confianza.
const MinLineWidth = LineHeight;

// Por debajo, el reconocedor está leyendo ruido: la silueta de la foto, un icono.
const MinLineScore = 0.5;

/**
 * OCR con PaddleOCR (PP-OCRv5: detector DB y reconocedor CTC latino) sobre ONNX Runtime. Las
 * lecturas pasan de una en una por los modelos: onnxruntime-web no admite dos a la vez en una sesión.
 */
export class PaddleRecognizer implements TextRecognizer {
  private models: Promise<readonly [ModelRun, ModelRun]> | null = null;
  private turn: Promise<unknown> = Promise.resolve();

  constructor(private readonly deps: PaddleDeps) {}

  recognize(image: RgbaImage, preparation: ImagePreparation, signal?: AbortSignal, headerBottom = 0): Promise<OcrPage> {
    return this.inTurn(async () => {
      const source = preparation === ImagePreparation.HighContrast ? toDarkTextOnLight(image) : image;
      return new OcrPage(await this.readPage(source, signal, headerBottom), image.width, image.height);
    });
  }

  recognizeComposite(image: RgbaImage, composite: Composite, signal?: AbortSignal): Promise<OcrPage> {
    return this.inTurn(async () => {
      const composed = toDarkTextOnLight(compose(image, composite));
      return new OcrPage(await this.readPage(composed, signal), composite.width, composite.height);
    });
  }

  recognizeLine(image: RgbaImage, area: Box, alphabet: string, signal?: AbortSignal): Promise<OcrLine> {
    return this.inTurn(async () => {
      const [line] = await this.readLines(image, [area], (c) => alphabet.includes(c), signal);
      const chars = line?.chars ?? [];
      return { text: chars.map((c) => c.char).join(''), confidence: mean(chars.map((c) => c.probability)) * 100 };
    });
  }

  /** Abre los dos modelos antes de la primera lectura. */
  async warmUp(): Promise<void> {
    await this.open();
  }

  private inTurn<T>(work: () => Promise<T>): Promise<T> {
    const result = this.turn.then(work);
    this.turn = result.catch(() => undefined);
    return result;
  }

  private open(): Promise<readonly [ModelRun, ModelRun]> {
    this.models ??= Promise.all([this.deps.createSession('detector'), this.deps.createSession('recognizer')]);
    return this.models;
  }

  private async readPage(image: RgbaImage, signal?: AbortSignal, headerBottom = 0): Promise<OcrWord[]> {
    const boxes = (await this.detect(image, signal)).filter((box) => box.centerY >= headerBottom);
    const lines = await this.readLines(image, boxes, null, signal);
    return lines
      .filter((line) => line.chars.length > 0 && mean(line.chars.map((c) => c.probability)) >= MinLineScore)
      .flatMap((line) => splitWords(line.chars, inkBounds(image, line.box) ?? line.box));
  }

  private async detect(image: RgbaImage, signal?: AbortSignal): Promise<Box[]> {
    const [detector] = await this.open();
    const scale = Math.min(
      Math.max(1, MinDetectionSide / Math.min(image.width, image.height)),
      MaxDetectionSide / Math.max(image.width, image.height),
    );
    const width = Math.max(32, Math.round((image.width * scale) / 32) * 32);
    const height = Math.max(32, Math.round((image.height * scale) / 32) * 32);
    const input = toPlanes(this.deps.resize(image, width, height), width, DetectionMean, DetectionStd);

    signal?.throwIfAborted();
    const { data } = await detector(input, [1, 3, height, width]);
    const sx = image.width / width;
    const sy = image.height / height;
    return findTextBoxes(data, width, height).map((b) => {
      const x = Math.max(0, b.x * sx);
      const y = Math.max(0, b.y * sy);
      return new Box(x, y, Math.min(image.width, b.right * sx) - x, Math.min(image.height, b.bottom * sy) - y);
    });
  }

  private async readLines(
    image: RgbaImage,
    boxes: readonly Box[],
    allowed: ((char: string) => boolean) | null,
    signal?: AbortSignal,
  ): Promise<TextLine[]> {
    const [, recognizer] = await this.open();
    const lines: TextLine[] = [];

    // Una línea por ejecución, sin lotes: PaddleOCR junta varias rellenando hasta la más ancha y
    // ese relleno cuesta lo mismo que el texto; con lotes de 8, un hilo tardaba casi un 40 % más.
    for (const box of boxes) {
      signal?.throwIfAborted();
      const area = areaOf(box, image);
      const width = Math.min(MaxLineWidth, Math.ceil((LineHeight * area.width) / area.height));
      const line = this.deps.resize(crop(image, area), width, LineHeight);
      const rowWidth = Math.max(MinLineWidth, width);
      const input = toPlanes(line, rowWidth, RecognitionMean, RecognitionStd);

      const { data, dims } = await recognizer(input, [1, 3, LineHeight, rowWidth]);
      const stepWidth = (rowWidth / dims[1]!) * (area.width / width);
      const chars = decodeLine(data, dims[2]!, this.deps.characters, allowed).map((c) => ({
        char: c.char,
        x: area.x + (c.step + 0.5) * stepWidth,
        probability: c.probability,
      }));
      lines.push({ box, chars });
    }

    return lines;
  }
}

/**
 * La imagen como tres planos B, G, R normalizados, el orden de OpenCV con el que se entrenó. Lo
 * que sobra a la derecha de rowWidth queda a cero, el relleno de PaddleOCR.
 */
function toPlanes(image: RgbaImage, rowWidth: number, mean: readonly number[], std: readonly number[]): Float32Array {
  const plane = rowWidth * image.height;
  const planes = new Float32Array(3 * plane);
  const { data, width, height } = image;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const o = y * rowWidth + x;
      planes[o] = (data[i + 2]! / 255 - mean[0]!) / std[0]!;
      planes[o + plane] = (data[i + 1]! / 255 - mean[1]!) / std[1]!;
      planes[o + 2 * plane] = (data[i]! / 255 - mean[2]!) / std[2]!;
    }
  }

  return planes;
}
