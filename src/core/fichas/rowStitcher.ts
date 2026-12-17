import { Composite, CompositePiece } from '../ocr/composite';
import { Box, type OcrPage } from '../ocr/ocrPage';
import { FichaField } from './ficha';
import { FichaReader } from './fichaReader';
import { OcrValues } from './ocrValues';

/** Una fila de la tabla cuyo número no se leyó: dónde está la etiqueta y dónde debería estar el valor. */
export class RetryRow {
  constructor(
    readonly field: FichaField,
    readonly label: Box,
    readonly value: Box,
    readonly textHeight: number,
  ) {}
}

// Hueco entre la etiqueta y el número, en alturas de letra: el de una palabra a otra.
const wordGap = 0.4;

/**
 * Segunda lectura de los números sueltos de la tabla (ByC, BOLO, arrestos). En la captura
 * están lejos de su etiqueta y el OCR de Windows ignora un dígito solo: ni siquiera lo lee
 * recortado aparte. Lo lee si va pegado a su etiqueta como una palabra más, así que se
 * recorta cada etiqueta y su número y se pegan juntos, una fila debajo de otra.
 */
export class RowStitcher {
  static compose(rows: readonly RetryRow[]): Composite {
    const margin = Math.max(...rows.map((r) => r.label.height));
    const pieces: CompositePiece[] = [];
    let y = margin;
    let width = 0;

    for (const row of rows) {
      const label = new Box(margin, y, row.label.width, row.label.height);
      const value = new Box(label.right + row.textHeight * wordGap, y + (row.value.y - row.label.y), row.value.width, row.value.height);

      pieces.push(new CompositePiece(row.label, label));
      pieces.push(new CompositePiece(row.value, value, true));

      width = Math.max(width, value.right);
      y += Math.max(label.height, value.height) + row.label.height;
    }

    return new Composite(pieces, width + margin, y);
  }

  static readNumbers(page: OcrPage, composite: Composite, rows: readonly RetryRow[]): ReadonlyMap<FichaField, number> {
    const numbers = new Map<FichaField, number>();

    rows.forEach((row, i) => {
      const label = composite.pieces[2 * i]!.target;
      const value = composite.pieces[2 * i + 1]!.target;

      const text = page.words
        .filter((w) => w.bounds.centerY >= value.y && w.bounds.centerY <= value.bottom)
        .filter((w) => w.bounds.right > label.right)
        .sort((a, b) => a.bounds.x - b.bounds.x)
        .map((w) => w.text)
        .join(' ');

      const number = OcrValues.number(text);
      if (number !== null && (row.field !== FichaField.Age || FichaReader.isCredibleAge(number))) {
        numbers.set(row.field, number);
      }
    });

    return numbers;
  }
}
