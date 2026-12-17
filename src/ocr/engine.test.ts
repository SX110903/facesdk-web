import { afterEach, describe, expect, it, vi } from 'vitest';
import { Ficha, FichaField } from '../core/fichas/ficha';
import { FichaReading, ReadingNote } from '../core/fichas/fichaReading';
import { Box } from '../core/ocr/ocrPage';
import { RgbaImage } from '../core/ocr/rgbaImage';
import type { OcrReply, OcrRequest } from './paddle/protocol';

type Answer = (request: OcrRequest) => OcrReply | null;

/** Un worker de mentira: contesta lo que diga `answer`, copiado como lo copiaría el navegador. */
class FakeWorker {
  static answer: Answer = () => null;
  static received: OcrRequest[] = [];
  onmessage: ((event: { data: OcrReply }) => void) | null = null;
  onerror: ((event: unknown) => void) | null = null;

  postMessage(request: OcrRequest): void {
    FakeWorker.received.push(request);
    const reply = FakeWorker.answer(request);
    if (reply !== null) {
      queueMicrotask(() => this.onmessage?.({ data: structuredClone(reply) }));
    }
  }

  terminate(): void {}
}

vi.stubGlobal('Worker', FakeWorker);
const { OcrUnavailableException, engineStatus, readCapture, warmUpEngine } = await import('./engine');

const image = new RgbaImage(2, 1, new Uint8ClampedArray(8));

afterEach(() => {
  FakeWorker.received = [];
});

describe('engine', () => {
  it('reports why the OCR did not load and tries again on the next call', async () => {
    expect(engineStatus()).toBe('sin cargar');
    FakeWorker.answer = (r) => ({ type: 'failed', id: r.id, message: 'Failed to fetch /paddle/det.onnx', unavailable: true });

    const failed = warmUpEngine();
    expect(engineStatus()).toBe('cargando');
    await expect(failed).rejects.toBeInstanceOf(OcrUnavailableException);
    await expect(failed).rejects.toThrow('No se ha podido cargar el OCR que lleva Tai dentro.');
    expect(engineStatus()).toBe('no disponible. Failed to fetch /paddle/det.onnx');

    FakeWorker.answer = (r) => ({ type: 'done', id: r.id });
    await warmUpEngine();

    expect(engineStatus()).toBe('listo');
    expect(FakeWorker.received.map((r) => r.type)).toEqual(['warmUp', 'warmUp']);
  });

  it('gives back the reading with its classes and where the ficha was', async () => {
    const reading = new FichaReading(new Ficha({ name: 'Iker Soto', bolos: 2 }), [new ReadingNote(FichaField.Bolos, 'revisar')], [], null, new Map([
      [FichaField.Name, new Box(1, 2, 3, 4)],
    ]));
    FakeWorker.answer = (r) => ({ type: 'done', id: r.id, area: new Box(10, 20, 30, 40), reading });

    const read = await readCapture(image);

    expect(read.area).toEqual(new Box(10, 20, 30, 40));
    expect(read.area).toBeInstanceOf(Box);
    expect(read.reading).toBeInstanceOf(FichaReading);
    expect(read.reading.ficha.name).toBe('Iker Soto');
    expect(read.reading.fieldsToReview).toContain(FichaField.Bolos);
    expect(read.reading.sources.get(FichaField.Name)?.right).toBe(4);
    expect(image.data.length).toBe(8);
  });

  it('a read stops waiting when it is cancelled and tells the worker', async () => {
    FakeWorker.answer = (r) => (r.type === 'read' || r.type === 'cancel' ? null : { type: 'done', id: r.id });
    const controller = new AbortController();

    const read = readCapture(image, controller.signal);
    await vi.waitFor(() => expect(FakeWorker.received.some((r) => r.type === 'read')).toBe(true));
    controller.abort();

    await expect(read).rejects.toThrow();
    expect(FakeWorker.received.at(-1)?.type).toBe('cancel');
  });
});
