import { Box, OcrWord } from '../../core/ocr/ocrPage';

// Los valores de DBPostProcess en el inference.yml del detector PP-OCRv5.
const BinaryThreshold = 0.3;
const BoxThreshold = 0.6;
const UnclipRatio = 1.5;
const MinBoxSide = 3;

// El hueco a partir del cual PhraseGrouper deja de juntar palabras: una línea detectada se parte
// ahí para que la etiqueta y su valor lleguen como frases distintas.
const MaxGapInHeights = 1.2;

/** Un carácter leído en una línea: x es su centro en la imagen original. */
export interface LineChar {
  readonly char: string;
  readonly x: number;
  readonly probability: number;
}

/**
 * Las cajas de texto del mapa de probabilidad del detector DB, en píxeles del mapa. Como
 * DBPostProcess de PaddleOCR, pero con rectángulos sin girar: una captura no trae texto inclinado.
 */
export function findTextBoxes(map: Float32Array, width: number, height: number): Box[] {
  const seen = new Uint8Array(width * height);
  const stack = new Int32Array(width * height);
  const boxes: Box[] = [];
  let size = 0;
  const visit = (i: number): void => {
    if (seen[i] === 0 && map[i]! > BinaryThreshold) {
      seen[i] = 1;
      stack[size++] = i;
    }
  };

  for (let start = 0; start < map.length; start++) {
    if (seen[start] !== 0 || map[start]! <= BinaryThreshold) {
      continue;
    }

    let left = width;
    let top = height;
    let right = 0;
    let bottom = 0;
    visit(start);
    while (size > 0) {
      const i = stack[--size]!;
      const x = i % width;
      const y = (i - x) / width;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
      if (x > 0) visit(i - 1);
      if (x < width - 1) visit(i + 1);
      if (y > 0) visit(i - width);
      if (y < height - 1) visit(i + width);
    }

    const w = right - left + 1;
    const h = bottom - top + 1;
    if (Math.min(w, h) < MinBoxSide || meanIn(map, width, left, top, w, h) < BoxThreshold) {
      continue;
    }

    // El detector marca el núcleo de cada línea, encogido al entrenar: se agranda como hace PaddleOCR (unclip).
    const d = (w * h * UnclipRatio) / (2 * (w + h));
    boxes.push(new Box(left - d, top - d, w + 2 * d, h + 2 * d));
  }

  return boxes;
}

/**
 * Decodificación CTC voraz: el más probable en cada paso, sin repetidos ni blancos. Con allowed,
 * solo compiten los caracteres admitidos, como la lista blanca de Tesseract.
 */
export function decodeLine(
  probs: Float32Array,
  classes: number,
  characters: readonly string[],
  allowed: ((char: string) => boolean) | null = null,
): { char: string; step: number; probability: number }[] {
  const charOf = (index: number): string => (index <= characters.length ? characters[index - 1]! : ' ');
  const admitted = allowed && Array.from({ length: classes }, (_, c) => c > 0 && allowed(charOf(c)));
  const decoded: { char: string; step: number; probability: number }[] = [];
  let previous = 0;

  for (let step = 0; (step + 1) * classes <= probs.length; step++) {
    const row = step * classes;
    let best = 0;
    for (let c = 1; c < classes; c++) {
      if ((!admitted || admitted[c]) && probs[row + c]! > probs[row + best]!) {
        best = c;
      }
    }

    if (best !== 0 && best !== previous) {
      decoded.push({ char: charOf(best), step, probability: probs[row + best]! });
    }

    previous = best;
  }

  return decoded;
}

/**
 * Parte una línea en palabras donde el hueco entre dos caracteres pasa de 1,2 alturas de línea.
 * El hueco se mide entre centros menos el avance típico de un carácter en esa línea.
 */
export function splitWords(chars: readonly LineChar[], line: Box): OcrWord[] {
  const visible = chars.filter((c) => c.char !== ' ');
  const advance = median(visible.slice(1).map((c, i) => c.x - visible[i]!.x));
  const groups: LineChar[][] = [];
  let last: LineChar | null = null;

  for (const c of chars) {
    if (c.char !== ' ') {
      if (last === null || c.x - last.x - advance > line.height * MaxGapInHeights) {
        groups.push([]);
      }

      last = c;
    }

    groups[groups.length - 1]?.push(c);
  }

  return groups.map((group, i) => {
    const letters = group.filter((c) => c.char !== ' ');
    const left = i === 0 ? line.x : letters[0]!.x - advance / 2;
    const right = i === groups.length - 1 ? line.right : letters[letters.length - 1]!.x + advance / 2;
    const text = group.map((c) => c.char).join('').trim();
    return new OcrWord(text, new Box(left, line.y, right - left, line.height), mean(letters.map((c) => c.probability)) * 100);
  });
}

/** El character_dict de un inference.yml de PaddleOCR: una lista YAML con un carácter por elemento. */
export function parseCharacterDict(yml: string): string[] {
  const lines = yml.split(/\r?\n/);
  const start = lines.findIndex((l) => l.trim() === 'character_dict:');
  if (start < 0) {
    throw new Error('El inference.yml no tiene character_dict.');
  }

  const characters: string[] = [];
  for (const line of lines.slice(start + 1)) {
    const item = /^\s*- (.+)$/.exec(line);
    if (!item) {
      break;
    }

    const value = item[1]!;
    characters.push(
      value.startsWith("'") ? value.slice(1, -1).replaceAll("''", "'") : value.startsWith('"') ? (JSON.parse(value) as string) : value,
    );
  }

  return characters;
}

function meanIn(map: Float32Array, width: number, left: number, top: number, w: number, h: number): number {
  let sum = 0;
  for (let y = top; y < top + h; y++) {
    for (let x = left; x < left + w; x++) {
      sum += map[y * width + x]!;
    }
  }

  return sum / (w * h);
}

export function mean(values: readonly number[]): number {
  return values.length === 0 ? 0 : values.reduce((a, b) => a + b, 0) / values.length;
}

function median(values: readonly number[]): number {
  if (values.length === 0) {
    return 0;
  }

  const sorted = [...values].sort((a, b) => a - b);
  const middle = sorted.length >> 1;
  return sorted.length % 2 === 1 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
}
