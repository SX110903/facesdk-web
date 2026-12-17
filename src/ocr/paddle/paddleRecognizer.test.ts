import { describe, expect, it } from 'vitest';
import { RgbaImage } from '../../core/ocr/rgbaImage';
import { ImagePreparation } from '../../core/ocr/textRecognizer';
import { PaddleRecognizer, type ModelRun, type PaddleModel } from './paddleRecognizer';

// Una imagen lisa de 128 x 96: el detector falso marca dos líneas, una arriba y otra abajo.
const Width = 128;
const Height = 96;

/** Detector que ve texto en las filas 10-14 y 60-64, y reconocedor que lee una «A» y cuenta las líneas. */
function fakeModels(): { lines: number; createSession: (model: PaddleModel) => Promise<ModelRun> } {
  const models = {
    lines: 0,
    createSession: async (model: PaddleModel): Promise<ModelRun> =>
      model === 'detector'
        ? async () => ({ data: textRows([10, 60]), dims: [1, 1, Height, Width] })
        : async () => {
            models.lines++;
            return { data: new Float32Array([0.05, 0.9, 0.05]), dims: [1, 1, 3] };
          },
  };
  return models;
}

function textRows(tops: readonly number[]): Float32Array {
  const map = new Float32Array(Width * Height);
  for (const top of tops) {
    for (let row = top; row < top + 5; row++) {
      map.fill(0.9, row * Width + 10, row * Width + 60);
    }
  }

  return map;
}

describe('PaddleRecognizer', () => {
  const image = new RgbaImage(Width, Height, new Uint8ClampedArray(Width * Height * 4).fill(200));
  const resize = (_: RgbaImage, width: number, height: number) => new RgbaImage(width, height, new Uint8ClampedArray(width * height * 4));

  it('reads every line of the page', async () => {
    const models = fakeModels();
    const recognizer = new PaddleRecognizer({ createSession: models.createSession, resize, characters: ['A'] });

    const page = await recognizer.recognize(image, ImagePreparation.Original);

    expect(page.words.map((w) => w.text)).toEqual(['A', 'A']);
    expect(models.lines).toBe(2);
  });

  it('does not run the recognizer on lines above the header', async () => {
    const models = fakeModels();
    const recognizer = new PaddleRecognizer({ createSession: models.createSession, resize, characters: ['A'] });

    const page = await recognizer.recognize(image, ImagePreparation.Original, undefined, 40);

    expect(page.words).toHaveLength(1);
    expect(page.words[0]!.bounds.y).toBeGreaterThan(40);
    expect(models.lines).toBe(1);
  });
});
