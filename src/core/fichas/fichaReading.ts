import { Box } from '../ocr/ocrPage';
import type { OcrLine } from '../ocr/textRecognizer';
import { Ficha, FichaField, FichaFields } from './ficha';
import { OcrValues } from './ocrValues';
import type { RetryRow } from './rowStitcher';

/** Algo que conviene revisar antes de copiar. field es null si afecta a toda la ficha. */
export class ReadingNote {
  constructor(
    readonly field: FichaField | null,
    readonly message: string,
  ) {}
}

const otherPass = 'Leído en otra pasada; compruébalo.';

export const codeHasDigits = 'El código tiene números: comprueba que no sea una O, una I o una B.';

export const unsureReading = 'Leído con poca seguridad; compruébalo.';

// Confianza (de 0 a 100) que ha de tener la relectura de un número para quitarle el aviso, y
// los avisos que quita. En el corpus no dejó pasar ningún número mal.
const trustedReread = 85;
const rereadClears = [otherPass, unsureReading];

export function codesDiffer(table: string, caption: string): string {
  return `El código sale distinto en la tabla (${table}) y bajo la foto (${caption}).`;
}

/** El resultado de leer una captura: la ficha y lo que hay que revisar. */
export class FichaReading {
  private readonly doubts: readonly ReadingNote[];

  constructor(
    readonly ficha: Ficha,
    doubts: readonly ReadingNote[],
    /** Filas con etiqueta pero sin número, para leerlas otra vez por separado. */
    readonly rowsToRetry: readonly RetryRow[] = [],
    /** Dónde está, más o menos, la foto de la ficha en la captura. Null si no ha cargado. */
    readonly photo: Box | null = null,
    /** De qué recuadro de la captura salió cada valor de la ficha. Los campos sin valor no están. */
    readonly sources: ReadonlyMap<FichaField, Box> = new Map(),
    /** El código pequeño bajo la foto, aunque el código se haya tomado de la tabla. */
    readonly captionCode: Box | null = null,
  ) {
    this.doubts = [...doubts];
  }

  /**
   * Rehace una lectura que llega de un worker: el mensaje trae los datos pero no las clases.
   * Las filas para releer no viajan; ya no hacen falta.
   */
  static revive(data: FichaReading): FichaReading {
    const box = (b: Box | null) => (b === null ? null : new Box(b.x, b.y, b.width, b.height));
    return new FichaReading(
      new Ficha(data.ficha),
      data.doubts.map((d) => new ReadingNote(d.field, d.message)),
      [],
      box(data.photo),
      new Map([...data.sources].map(([field, b]) => [field, box(b)!])),
      box(data.captionCode),
    );
  }

  get missingFields(): readonly FichaField[] {
    return FichaFields.all.filter((f) => !this.ficha.has(f));
  }

  get isComplete(): boolean {
    return this.missingFields.length === 0;
  }

  /** Dudas de lectura y, al final, los campos que no se pudieron leer. */
  get notes(): readonly ReadingNote[] {
    return [...this.doubts, ...this.missingFields.map((f) => new ReadingNote(f, `No he podido leer ${FichaFields.describe(f)}.`))];
  }

  get fieldsToReview(): readonly FichaField[] {
    return [...new Set(this.notes.flatMap((n) => (n.field === null ? [] : [n.field])))];
  }

  /**
   * Rellena los campos que faltan con los de otra lectura de la misma captura. Lo que ya
   * se leyó aquí no se toca, y lo que se toma prestado trae sus propias notas: la otra
   * lectura es tan buena como esta y ya marca lo que leyó con poca seguridad.
   */
  completeWith(fallback: FichaReading): FichaReading {
    let ficha = this.ficha.with({ photoLoaded: this.ficha.photoLoaded && fallback.ficha.photoLoaded });
    const borrowed = this.missingFields.filter((f) => fallback.ficha.has(f));
    const sources = new Map(this.sources);

    for (const field of borrowed) {
      ficha = ficha.withFieldFrom(fallback.ficha, field);
      const source = fallback.sources.get(field);
      if (source !== undefined) {
        sources.set(field, source);
      }
    }

    const fallbackDoubts = fallback.doubts.filter((d) => d.field !== null && borrowed.includes(d.field));
    const doubts = [...this.doubts.filter((d) => d.field === null || !borrowed.includes(d.field)), ...fallbackDoubts];

    const photo = ficha.photoLoaded ? (this.photo ?? fallback.photo) : null;
    const rows = this.rowsToRetry.filter((r) => !ficha.has(r.field));
    return new FichaReading(ficha, doubts, rows, photo, sources, this.captionCode ?? fallback.captionCode);
  }

  /** Añade números leídos en la segunda pasada, marcados para revisar. */
  withRetriedNumbers(numbers: ReadonlyMap<FichaField, number>): FichaReading {
    let ficha = this.ficha;
    const doubts = [...this.doubts];
    const sources = new Map(this.sources);

    for (const [field, value] of numbers) {
      if (this.ficha.has(field)) {
        continue;
      }

      ficha = ficha.withNumber(field, value);
      doubts.push(new ReadingNote(field, otherPass));
      const row = this.rowsToRetry.find((r) => r.field === field);
      if (row !== undefined) {
        sources.set(field, row.value);
      }
    }

    const rows = this.rowsToRetry.filter((r) => !ficha.has(r.field));
    return new FichaReading(ficha, doubts, rows, this.photo, sources, this.captionCode);
  }

  /**
   * Coteja el código, leído de la tabla, con lo que da releer su recuadro de la tabla y el de
   * bajo la foto. Si alguna relectura sale distinta se queda el de la tabla, marcado. El aviso de
   * que tiene números no se quita aunque coincidan: las tres lecturas suelen confundir igual la O.
   */
  withRereadCode(table: OcrLine, caption: OcrLine | null): FichaReading {
    const code = this.ficha.code;
    const fromTable = OcrValues.code(table.text);
    const fromCaption = caption === null ? null : OcrValues.code(caption.text);

    if (fromCaption !== null && fromCaption !== code) {
      // Delante de las demás: cada campo enseña solo su primera nota y esta trae las dos lecturas.
      const note = new ReadingNote(FichaField.Code, codesDiffer(code, fromCaption));
      return this.withDoubts([note, ...this.doubts.filter((d) => d.field !== note.field || d.message !== note.message)]);
    }

    if (fromTable !== null && fromTable !== code) {
      return this.withDoubt(new ReadingNote(FichaField.Code, otherPass));
    }

    return this;
  }

  /**
   * Coteja un número dudoso con lo que da releer su recuadro solo con cifras. Si sale lo mismo
   * y con confianza, sobran los avisos de otra pasada y de poca seguridad; los demás se quedan.
   */
  withRereadNumber(field: FichaField, line: OcrLine): FichaReading {
    const number = OcrValues.number(line.text);
    if (number === null) {
      return this;
    }

    if (number !== this.ficha[field]) {
      return this.withDoubt(new ReadingNote(field, otherPass));
    }

    return line.confidence >= trustedReread
      ? this.withDoubts(this.doubts.filter((d) => d.field !== field || !rereadClears.includes(d.message)))
      : this;
  }

  private withDoubt(note: ReadingNote): FichaReading {
    const known = this.doubts.some((d) => d.field === note.field && d.message === note.message);
    return known ? this : this.withDoubts([...this.doubts, note]);
  }

  private withDoubts(doubts: readonly ReadingNote[]): FichaReading {
    return new FichaReading(this.ficha, doubts, this.rowsToRetry, this.photo, this.sources, this.captionCode);
  }
}
