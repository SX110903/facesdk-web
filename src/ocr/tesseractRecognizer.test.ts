import { afterAll, describe, expect, it } from 'vitest';
import { FichaImage } from '../../bench/corpus/fichaImage';
import { createNodeRecognizer, loadRgba } from '../../bench/nodeOcr';
import { CaptureReader } from '../core/fichas/captureReader';
import { Ficha, Sex } from '../core/fichas/ficha';
import type { FichaReading } from '../core/fichas/fichaReading';
import { Composite, CompositePiece } from '../core/ocr/composite';
import { Box } from '../core/ocr/ocrPage';
import { ImagePreparation } from '../core/ocr/textRecognizer';
import { blankImage } from './pixels';
import type { Resize } from './raster';
import { TesseractRecognizer, type OcrWorker, type WorkerWord } from './tesseractRecognizer';

// La ampliación no importa aquí: el worker de mentira no mira la imagen.
const blankResize: Resize = async (_image, width, height, area) => blankImage(area?.width ?? width, area?.height ?? height);

class FakeWorker implements OcrWorker {
  readonly calls: Record<string, string>[] = [];
  running = 0;
  mostRunning = 0;
  terminated = false;

  constructor(
    private readonly words: readonly WorkerWord[] = [],
    private failure: unknown = null,
  ) {}

  async recognize(_image: Uint8Array, parameters: Readonly<Record<string, string>>): Promise<readonly WorkerWord[]> {
    this.calls.push({ ...parameters });
    this.running++;
    this.mostRunning = Math.max(this.mostRunning, this.running);
    await new Promise((resolve) => setTimeout(resolve, 5));
    this.running--;

    if (this.failure !== null) {
      const failure = this.failure;
      this.failure = null;
      throw failure;
    }

    return this.words;
  }

  async terminate(): Promise<void> {
    this.terminated = true;
  }
}

function word(text: string, x0: number, y0: number, x1: number, y1: number, confidence = 90): WorkerWord {
  return { text, confidence, bbox: { x0, y0, x1, y1 } };
}

function recognizerWith(...workers: FakeWorker[]): TesseractRecognizer {
  const pending = [...workers];
  return new TesseractRecognizer({
    createWorker: async () => {
      const next = pending.shift();
      if (next === undefined) {
        throw new Error('sin worker');
      }

      return next;
    },
    resize: blankResize,
  });
}

// 600 x 230 se amplía al triple, el máximo.
const small = blankImage(600, 230);

describe('TesseractRecognizer with a fake worker', () => {
  it('reads a page as sparse text and returns the words where they are in the capture', async () => {
    const worker = new FakeWorker([word(' Edad ', 300, 150, 360, 180, 87)]);

    const page = await recognizerWith(worker).recognize(small, ImagePreparation.HighContrast);

    expect(worker.calls[0]).toMatchObject({ tessedit_pageseg_mode: '11', user_defined_dpi: '70' });
    expect([page.width, page.height]).toEqual([600, 230]);
    expect(page.words).toHaveLength(1);
    expect(page.words[0]!.text).toBe('Edad');
    expect(page.words[0]!.confidence).toBe(87);
    expect(page.words[0]!.bounds).toEqual(new Box(100, 50, 20, 10));
  });

  it('reads the original image with the full layout analysis', async () => {
    const worker = new FakeWorker();

    await recognizerWith(worker).recognize(small, ImagePreparation.Original);

    expect(worker.calls[0]!['tessedit_pageseg_mode']).toBe('3');
  });

  it('reads a composite as one block and in its own size', async () => {
    const worker = new FakeWorker([word('6', 300, 30, 330, 60)]);
    const composite = new Composite([new CompositePiece(new Box(10, 10, 40, 20), new Box(5, 5, 40, 20))], 120, 40);

    const page = await recognizerWith(worker).recognizeComposite(small, composite);

    expect(worker.calls[0]!['tessedit_pageseg_mode']).toBe('6');
    expect([page.width, page.height]).toEqual([120, 40]);
    expect(page.words[0]!.bounds).toEqual(new Box(100, 10, 10, 10));
  });

  it('reads a line with only the characters given', async () => {
    const worker = new FakeWorker([word('#PL', 0, 0, 10, 10, 80), word('MX', 12, 0, 20, 10, 60)]);

    const line = await recognizerWith(worker).recognizeLine(small, new Box(10, 10, 60, 16), '#ABC');

    expect(worker.calls[0]).toMatchObject({ tessedit_pageseg_mode: '7', tessedit_char_whitelist: '#ABC' });
    expect(line).toEqual({ text: '#PL MX', confidence: 70 });
  });

  it('a line without text has no confidence', async () => {
    expect(await recognizerWith(new FakeWorker()).recognizeLine(small, new Box(0, 0, 10, 10), '0123456789')).toEqual({
      text: '',
      confidence: 0,
    });
  });

  it('sends one reading at a time to the worker', async () => {
    const worker = new FakeWorker([word('x', 0, 0, 3, 3)]);
    const recognizer = recognizerWith(worker);

    await Promise.all([
      recognizer.recognize(small, ImagePreparation.HighContrast),
      recognizer.recognize(small, ImagePreparation.Original),
      recognizer.recognizeLine(small, new Box(0, 0, 10, 10), '0'),
    ]);

    expect(worker.calls).toHaveLength(3);
    expect(worker.mostRunning).toBe(1);
  });

  it('a reading cancelled while it waits never reaches the worker', async () => {
    const worker = new FakeWorker();
    const recognizer = recognizerWith(worker);
    const cancel = new AbortController();

    const first = recognizer.recognize(small, ImagePreparation.HighContrast);
    const second = recognizer.recognize(small, ImagePreparation.Original, cancel.signal);
    cancel.abort();

    await first;
    await expect(second).rejects.toMatchObject({ name: 'AbortError' });
    expect(worker.calls).toHaveLength(1);
  });

  it('after a worker fails the next reading starts another', async () => {
    const broken = new FakeWorker([], 'RuntimeError: memory access out of bounds');
    const fresh = new FakeWorker([word('Raza', 0, 0, 30, 9)]);
    const recognizer = recognizerWith(broken, fresh);

    await expect(recognizer.recognize(small, ImagePreparation.HighContrast)).rejects.toThrow(Error);
    const page = await recognizer.recognize(small, ImagePreparation.HighContrast);

    expect(broken.terminated).toBe(true);
    expect(page.words[0]!.text).toBe('Raza');
  });

  it('if the worker does not start, the next reading tries again', async () => {
    let attempts = 0;
    const recognizer = new TesseractRecognizer({
      createWorker: async () => {
        attempts++;
        if (attempts === 1) {
          throw 'Network error while fetching /ocr/spa.traineddata';
        }

        return new FakeWorker();
      },
      resize: blankResize,
    });

    await expect(recognizer.warmUp()).rejects.toThrow('spa.traineddata');
    await recognizer.recognize(small, ImagePreparation.HighContrast);

    expect(attempts).toBe(2);
  });
});

describe('TesseractRecognizer with Tesseract', () => {
  const recognizer = createNodeRecognizer();
  const reader = new CaptureReader(recognizer);
  const read = async (image: FichaImage): Promise<FichaReading> => reader.read(await loadRgba(image.toPng()));
  afterAll(() => recognizer.terminate());

  it('reads every field of a drawn ficha', async () => {
    const { ficha } = await read(new FichaImage());

    expect(ficha).toEqual(
      new Ficha({ name: 'Iker Soto', code: '#KQRT', sex: Sex.Male, age: 23, ethnicity: 'Afroamericano', residence: 'Chamber', activeByC: 1, bolos: 0, arrests: 2 }),
    );
  });

  it.each([
    ['0', '0', '0', false],
    ['0', '0', '0', true],
    ['1', '1', '1', false],
    ['1', '1', '1', true],
    ['0', '1', '0', true],
    ['1', '0', '6', true],
    ['3', '1', '14', false],
  ])('reads zeros and ones in the record (%s, %s, %s, icons %s)', async (activeByC, bolos, arrests, alertIcons) => {
    const { ficha } = await read(new FichaImage({ activeByC, bolos, arrests, alertIcons }));

    expect([ficha.activeByC, ficha.bolos, ficha.arrests]).toEqual([Number(activeByC), Number(bolos), Number(arrests)]);
  });

  it.each([0.85, 1.25, 1.5])('reads captures taken with another zoom (%f)', async (scale) => {
    const reading = await read(
      new FichaImage({ name: 'Marta Vidal', code: '#ZBNA', gender: 'Femenino', activeByC: '0', bolos: '2', arrests: '0', alertIcons: true, scale }),
    );

    expect(reading.isComplete, reading.notes.map((n) => n.message).join(' ')).toBe(true);
    expect(reading.ficha.name).toBe('Marta Vidal');
    expect(reading.ficha.code).toBe('#ZBNA');
    expect(reading.ficha.sex).toBe(Sex.Female);
    expect([reading.ficha.activeByC, reading.ficha.bolos, reading.ficha.arrests]).toEqual([0, 2, 0]);
  });

  it('reads the example capture', async () => {
    const { ficha } = await reader.read(await loadRgba('bench/corpus/ficha-ejemplo.png'));

    expect(ficha).toEqual(
      new Ficha({ name: 'Dario Fuentes', code: '#PLMX', sex: Sex.Male, age: 21, ethnicity: 'Caucásica', residence: 'Adams', activeByC: 0, bolos: 0, arrests: 6 }),
    );
  });

  it('notices when the photo does not load', async () => {
    const { ficha } = await read(new FichaImage({ brokenPhoto: true }));

    expect(ficha.photoLoaded).toBe(false);
    expect(ficha.name).toBe('Iker Soto');
  });

  it('places each word where it is in the capture', async () => {
    const page = await recognizer.recognize(await loadRgba(new FichaImage().toPng()), ImagePreparation.HighContrast);

    expect([page.width, page.height]).toEqual([1185, 460]);
    const labels = page.words.filter((w) => w.text.startsWith('Residencia'));
    expect(labels, page.words.map((w) => w.text).join(' ')).toHaveLength(1);
    const label = labels[0];
    expect(label!.bounds.x).toBeGreaterThanOrEqual(430);
    expect(label!.bounds.x).toBeLessThanOrEqual(446);
    expect(label!.bounds.centerY).toBeGreaterThanOrEqual(238);
    expect(label!.bounds.centerY).toBeLessThanOrEqual(250);
    expect(label!.bounds.height).toBeGreaterThanOrEqual(9);
    expect(label!.bounds.height).toBeLessThanOrEqual(15);
  });

  it('reads a lone digit stitched to its label', async () => {
    // La fila de BOLO, con el 0 suelto al otro lado de la tabla y el icono de alerta delante.
    const capture = await loadRgba(new FichaImage({ bolos: '0', alertIcons: true }).toPng());
    const composite = new Composite(
      [
        new CompositePiece(new Box(434, 368, 130, 18), new Box(13, 13, 130, 18)),
        new CompositePiece(new Box(1033, 368, 43, 18), new Box(148, 13, 43, 18), true),
      ],
      204,
      44,
    );

    const page = await recognizer.recognizeComposite(capture, composite);

    expect([page.width, page.height]).toEqual([204, 44]);
    const digit = [...page.words].sort((a, b) => a.bounds.x - b.bounds.x).at(-1);
    expect(digit?.text, page.words.map((w) => w.text).join(' ')).toMatch(/^[0Oo]$/);
    expect(digit!.bounds.x).toBeGreaterThanOrEqual(140);
    expect(digit!.bounds.x).toBeLessThanOrEqual(170);
  });

  it('reads the code in its box', async () => {
    const capture = await loadRgba('bench/corpus/ficha-ejemplo.png');

    const line = await recognizer.recognizeLine(capture, new Box(180, 399, 50, 14), '#ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789');

    // La almohadilla sale como H; OcrValues.code ya cuenta con ello.
    expect(line.text).toMatch(/^[#H]PLMX$/);
    expect(line.confidence).toBeGreaterThan(50);
  });

  it('serves several readings at once', async () => {
    const one = await loadRgba(new FichaImage({ name: 'Hugo Ferrer', code: '#WRTE', arrests: '7' }).toPng());
    const other = await loadRgba(new FichaImage({ name: 'Marta Vidal', code: '#ZBNA', arrests: '4' }).toPng());

    const readings = await Promise.all([reader.read(one), reader.read(other), reader.read(one)]);

    expect(readings.map((r) => r.ficha.name)).toEqual(['Hugo Ferrer', 'Marta Vidal', 'Hugo Ferrer']);
    expect(readings.map((r) => r.ficha.arrests)).toEqual([7, 4, 7]);
  });
});
