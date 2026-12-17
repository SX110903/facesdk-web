import type { Box, OcrPage, OcrWord } from './ocrPage';
import { TextKey } from './textKey';

/** Palabras contiguas de un mismo renglón: una etiqueta, un valor o un título. */
export class Phrase {
  private readonly items: OcrWord[] = [];
  private box: Box;

  constructor(first: OcrWord) {
    this.items.push(first);
    this.box = first.bounds;
  }

  get bounds(): Box {
    return this.box;
  }

  get text(): string {
    return this.items.map((w) => w.text).join(' ');
  }

  get key(): string {
    return TextKey.from(this.text);
  }

  get words(): readonly OcrWord[] {
    return this.items;
  }

  add(word: OcrWord): void {
    this.items.push(word);
    this.box = this.box.union(word.bounds);
  }

  /**
   * Con la altura de la más baja: los dos iconos de alerta de ByC y BOLO pueden volver como un
   * solo recuadro que abarca las dos filas, y con la más alta contaba como de las dos.
   */
  sharesRowWith(other: Phrase): boolean {
    const height = Math.min(this.bounds.height, other.bounds.height);
    return Math.abs(this.bounds.centerY - other.bounds.centerY) <= height * 0.6;
  }

  toString(): string {
    return this.text;
  }
}

const maxGapInHeights = 1.2;
const minVerticalOverlap = 0.5;

/**
 * Junta las palabras sueltas del OCR en frases. Dos palabras van juntas si están en el
 * mismo renglón y el hueco entre ellas es como mucho un espacio normal. Así una etiqueta
 * y su valor, que en la ficha están en extremos opuestos, quedan separados.
 */
export class PhraseGrouper {
  static group(page: OcrPage): readonly Phrase[] {
    const phrases: Phrase[] = [];

    for (const word of [...page.words].sort((a, b) => a.bounds.x - b.bounds.x)) {
      let target: Phrase | null = null;
      for (const phrase of phrases) {
        if (continues(phrase, word) && (target === null || word.bounds.x - phrase.bounds.right < word.bounds.x - target.bounds.right)) {
          target = phrase;
        }
      }

      if (target === null) {
        phrases.push(new Phrase(word));
      } else {
        target.add(word);
      }
    }

    return phrases;
  }
}

function continues(phrase: Phrase, word: OcrWord): boolean {
  const last = phrase.words[phrase.words.length - 1]!.bounds;
  const next = word.bounds;
  const height = Math.max(last.height, next.height);
  const gap = next.x - last.right;

  const overlap = Math.min(last.bottom, next.bottom) - Math.max(last.y, next.y);
  const sameRow = overlap >= Math.min(last.height, next.height) * minVerticalOverlap;

  return sameRow && gap >= -height * 0.3 && gap <= height * maxGapInHeights;
}
