import { describe, expect, it } from 'vitest';
import { Box } from '../../core/ocr/ocrPage';
import { decodeLine, findTextBoxes, parseCharacterDict, splitWords, type LineChar } from './postprocess';

/** Caracteres de una línea, uno cada 7 px desde x, con huecos donde el texto lleva varios espacios. */
function charsOf(text: string, x: number): LineChar[] {
  return [...text].map((char, i) => ({ char, x: x + i * 7, probability: 0.9 }));
}

describe('splitWords', () => {
  const line = new Box(430, 250, 650, 11);

  it('separates a label from its value at the other end of the row', () => {
    const chars = [...charsOf('Edad ', 440), ...charsOf('21', 1060)];

    const words = splitWords(chars, line);

    expect(words.map((w) => w.text)).toEqual(['Edad', '21']);
    expect(words[0]!.bounds.x).toBe(line.x);
    expect(words[1]!.bounds.right).toBe(line.right);
    expect(words[0]!.bounds.right).toBeLessThan(words[1]!.bounds.x);
  });

  it('keeps words a space apart in one phrase', () => {
    const words = splitWords(charsOf('Dario Fuentes', 130), new Box(128, 378, 95, 16));

    expect(words.map((w) => w.text)).toEqual(['Dario Fuentes']);
    expect(words[0]!.confidence).toBeCloseTo(90);
  });

  it('reads nothing from a line of spaces', () => {
    expect(splitWords(charsOf('  ', 0), line)).toEqual([]);
  });
});

describe('decodeLine', () => {
  // Clases: 0 es el blanco de CTC, luego el diccionario y al final el espacio.
  const characters = ['o', '0'];
  const steps = (...rows: number[][]) => new Float32Array(rows.flat());

  it('drops blanks and repeats, but not a letter repeated after a blank', () => {
    const probs = steps([0.1, 0.8, 0.1, 0], [0.1, 0.8, 0.1, 0], [0.9, 0.05, 0.05, 0], [0.2, 0.7, 0.1, 0]);

    expect(decodeLine(probs, 4, characters).map((c) => [c.char, c.step])).toEqual([['o', 0], ['o', 3]]);
  });

  it('only lets the alphabet compete when one is given', () => {
    const probs = steps([0.01, 0.94, 0.05, 0]);

    const [digit] = decodeLine(probs, 4, characters, (c) => '0123456789'.includes(c));

    expect(digit).toEqual({ char: '0', step: 0, probability: expect.closeTo(0.05) });
  });
});

describe('findTextBoxes', () => {
  it('unclips confident regions and drops faint ones', () => {
    const width = 40;
    const map = new Float32Array(width * 20);
    const paint = (x: number, y: number, w: number, h: number, value: number) => {
      for (let row = y; row < y + h; row++) map.fill(value, row * width + x, row * width + x + w);
    };
    paint(2, 4, 12, 3, 0.9);
    paint(20, 12, 12, 3, 0.4);

    const boxes = findTextBoxes(map, width, 20);

    // Como unclip de PaddleOCR: área * 1,5 / perímetro por cada lado.
    const d = (12 * 3 * 1.5) / (2 * (12 + 3));
    expect(boxes).toEqual([new Box(2 - d, 4 - d, 12 + 2 * d, 3 + 2 * d)]);
  });
});

describe('parseCharacterDict', () => {
  it('reads plain and quoted YAML items in order', () => {
    const yml = ['PostProcess:', '  name: CTCLabelDecode', '  character_dict:', "  - '0'", '  - ñ', "  - ''''", "  - '\"'", '  - \\', "  - '#'", ''].join('\n');

    expect(parseCharacterDict(yml)).toEqual(['0', 'ñ', "'", '"', '\\', '#']);
  });
});
