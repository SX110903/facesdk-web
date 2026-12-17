import { describe, expect, it, vi } from 'vitest';
import type { OcrWorker } from './tesseractRecognizer';

const createTesseractWorker = vi.fn<(options: object) => Promise<OcrWorker>>();

vi.mock('./tesseractRecognizer', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./tesseractRecognizer')>()),
  createTesseractWorker: (options: object) => createTesseractWorker(options),
}));

const { OcrUnavailableException, engineStatus, getEngine } = await import('./engine');

const worker: OcrWorker = { recognize: async () => [], terminate: async () => {} };

describe('getEngine', () => {
  it('reports why the OCR did not load and tries again on the next call', async () => {
    expect(engineStatus()).toBe('sin cargar');
    createTesseractWorker.mockRejectedValueOnce(new Error('Failed to fetch /ocr/spa.traineddata'));

    const failed = getEngine();
    expect(engineStatus()).toBe('cargando');
    await expect(failed).rejects.toBeInstanceOf(OcrUnavailableException);
    await expect(failed).rejects.toThrow('No se ha podido cargar el OCR que lleva Tai dentro.');
    expect(engineStatus()).toBe('no disponible. Failed to fetch /ocr/spa.traineddata');

    createTesseractWorker.mockResolvedValueOnce(worker);
    const engine = await getEngine();

    expect(engineStatus()).toBe('listo');
    expect(await getEngine()).toBe(engine);
    expect(createTesseractWorker).toHaveBeenCalledTimes(2);
    expect(createTesseractWorker).toHaveBeenLastCalledWith({
      workerPath: '/ocr/worker.min.js',
      corePath: '/ocr',
      langPath: '/ocr',
      workerBlobURL: false,
    });
  });
});
