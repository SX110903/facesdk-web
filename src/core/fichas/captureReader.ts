import { Box } from '../ocr/ocrPage';
import type { RgbaImage } from '../ocr/rgbaImage';
import { ImagePreparation, type TextRecognizer } from '../ocr/textRecognizer';
import { FichaField, FichaFields } from './ficha';
import { FichaReader, numericFields } from './fichaReader';
import type { FichaReading } from './fichaReading';
import { RowStitcher } from './rowStitcher';

const codeAlphabet = '#ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
const digits = '0123456789';

/**
 * Lee una captura en hasta tres pasadas. La primera, con la imagen en alto contraste, lee
 * casi todo. Si faltan números de la tabla, se leen sus filas por separado. Si aún falta
 * algo, se repite con la imagen original y se completan los huecos; si no leyó nada, no hay
 * ficha que completar. Al final se releen el código y los números dudosos, cada uno en su
 * recuadro, para marcar lo que no cuadre.
 */
export class CaptureReader {
  constructor(private readonly recognizer: TextRecognizer) {}

  /** headerBottom: dónde acaba la barra amarilla, si se sabe; lo de encima no se lee. */
  async read(image: RgbaImage, signal?: AbortSignal, headerBottom = 0): Promise<FichaReading> {
    let reading = await this.readPage(image, ImagePreparation.HighContrast, headerBottom, signal);
    reading = await this.retryRows(image, reading, signal);

    if (!reading.isComplete && reading.missingFields.length < FichaFields.all.length) {
      const original = await this.readPage(image, ImagePreparation.Original, headerBottom, signal);
      reading = reading.completeWith(original);
    }

    return this.checkFields(image, reading, signal);
  }

  private async readPage(image: RgbaImage, preparation: ImagePreparation, headerBottom: number, signal?: AbortSignal): Promise<FichaReading> {
    const page = await this.recognizer.recognize(image, preparation, signal, headerBottom);
    return FichaReader.read(page);
  }

  private async retryRows(image: RgbaImage, reading: FichaReading, signal?: AbortSignal): Promise<FichaReading> {
    const rows = reading.rowsToRetry;
    if (rows.length === 0) {
      return reading;
    }

    const composite = RowStitcher.compose(rows);
    const page = await this.recognizer.recognizeComposite(image, composite, signal);
    return reading.withRetriedNumbers(RowStitcher.readNumbers(page, composite, rows));
  }

  /**
   * Vuelve a leer cada valor como una sola línea y solo con los caracteres que puede llevar:
   * el código en la tabla y bajo la foto, y los números ya marcados en su recuadro. Cuando
   * dos lecturas no coinciden, el campo queda marcado.
   */
  private async checkFields(image: RgbaImage, reading: FichaReading, signal?: AbortSignal): Promise<FichaReading> {
    const table = reading.sources.get(FichaField.Code);
    const caption = reading.captionCode;

    // Si el código solo salió bajo la foto ya va marcado y no hay tabla con la que cotejarlo.
    if (table !== undefined && table !== caption) {
      const tableLine = await this.recognizer.recognizeLine(image, inflate(table), codeAlphabet, signal);
      const captionLine = caption === null ? null : await this.recognizer.recognizeLine(image, inflate(caption), codeAlphabet, signal);
      reading = reading.withRereadCode(tableLine, captionLine);
    }

    for (const field of numericFields) {
      const box = reading.sources.get(field);
      if (box !== undefined && reading.fieldsToReview.includes(field)) {
        reading = reading.withRereadNumber(field, await this.recognizer.recognizeLine(image, box, digits, signal));
      }
    }

    return reading;
  }
}

/** Un margen de 0,3 veces el alto por cada lado, para que el OCR no lea la línea recortada. */
function inflate(box: Box): Box {
  const margin = box.height * 0.3;
  return new Box(box.x - margin, box.y - margin, box.width + margin * 2, box.height + margin * 2);
}
