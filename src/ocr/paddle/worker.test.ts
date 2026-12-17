import { afterAll, describe, expect, it, vi } from 'vitest';
import type { OcrReply } from './protocol';

// Un ONNX Runtime que abre los modelos al momento: aquí solo cuentan las descargas.
vi.mock('/ocr/ort.wasm.min.mjs', () => {
  class Tensor {
    constructor(
      readonly type: string,
      readonly data: Float32Array,
      readonly dims: readonly number[],
    ) {}
  }

  return {
    env: { wasm: {} },
    Tensor,
    InferenceSession: {
      create: async () => ({ inputNames: ['x'], outputNames: ['y'], run: async () => ({ y: new Tensor('float32', new Float32Array(1), [1, 1, 1]) }) }),
    },
  };
});

const sizes: Record<string, number> = { 'det.onnx': 4_826_518, 'rec.onnx': 8_042_023 };
const chunk = 64 * 1024;
const posted: OcrReply[] = [];
let cutRecognizerAt: number | null = null;

// El cuerpo de la descarga de un modelo, a trozos; con cutAt se corta ahí, como una conexión que falla.
function body(file: string, cutAt: number | null): ReadableStream<Uint8Array> {
  let sent = 0;
  return new ReadableStream({
    pull(controller) {
      if (cutAt !== null && sent >= cutAt) {
        controller.error(new TypeError('network error'));
        return;
      }

      const size = Math.min(chunk, sizes[file]! - sent);
      if (size <= 0) {
        controller.close();
        return;
      }

      sent += size;
      controller.enqueue(new Uint8Array(size));
    },
  });
}

vi.stubGlobal('fetch', async (url: string) => {
  const file = url.split('/').pop()!;
  return file === 'rec.yml'
    ? new Response('character_dict:\n- a\n- b\n')
    : new Response(body(file, file === 'rec.onnx' ? cutRecognizerAt : null));
});
vi.stubGlobal('self', { crossOriginIsolated: false, postMessage: (reply: OcrReply) => posted.push(reply), onmessage: null });

afterAll(() => {
  vi.unstubAllGlobals();
});

async function warmUp(id: number): Promise<OcrReply[]> {
  (globalThis.self as unknown as { onmessage: (event: { data: unknown }) => void }).onmessage({ data: { type: 'warmUp', id } });
  await vi.waitFor(() => expect(posted.some((reply) => reply.type !== 'progress' && reply.id === id)).toBe(true));
  return posted.splice(0);
}

describe('OCR worker', () => {
  it('counts the progress of a retry from zero', async () => {
    await import('./worker');

    cutRecognizerAt = 5_000_000;
    const failed = await warmUp(0);
    cutRecognizerAt = null;
    const retried = await warmUp(1);

    expect(failed.at(-1)?.type).toBe('failed');
    expect(retried.at(-1)?.type).toBe('done');
    const progress = retried.flatMap((reply) => (reply.type === 'progress' ? [reply.loaded / reply.total] : []));
    // Antes la barra seguía donde se quedó la descarga cortada: en el 77 % al primer trozo.
    expect(progress[0]).toBeLessThan(0.01);
    expect(progress.findIndex((fraction) => fraction >= 1)).toBe(progress.length - 1);
  });
});
