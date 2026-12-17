import { FichaReading } from '../core/fichas/fichaReading';
import { Box } from '../core/ocr/ocrPage';
import type { RgbaImage } from '../core/ocr/rgbaImage';
import type { OcrReply, OcrRequest } from './paddle/protocol';

/** El OCR no carga: el mensaje es el que se enseña, y cause, lo que falló de verdad. */
export class OcrUnavailableException extends Error {
  override readonly name = 'OcrUnavailableException';

  constructor(options?: ErrorOptions) {
    super(
      'No se ha podido cargar el OCR que lleva Tai dentro. Recarga la página y, si sigue pasando, abre un issue con el informe de diagnóstico.',
      options,
    );
  }
}

/** Lo leído de una captura: dónde estaba la ficha (null si se leyó la captura entera) y qué ponía. */
export interface CaptureRead {
  readonly area: Box | null;
  readonly reading: FichaReading;
}

type Pending = { resolve: (reply: Extract<OcrReply, { type: 'done' }>) => void; reject: (error: Error) => void };

let worker: Worker | null = null;
let ready: Promise<void> | null = null;
let status = 'sin cargar';
let nextId = 0;
const pending = new Map<number, Pending>();
const progressListeners = new Set<(fraction: number) => void>();

function connect(): Worker {
  if (worker !== null) {
    return worker;
  }

  const created = new Worker(new URL('./paddle/worker.ts', import.meta.url), { type: 'module' });
  created.onmessage = ({ data: reply }: MessageEvent<OcrReply>) => {
    if (reply.type === 'progress') {
      progressListeners.forEach((listener) => listener(reply.loaded / reply.total));
      return;
    }

    const waiting = pending.get(reply.id);
    pending.delete(reply.id);
    if (reply.type === 'done') {
      waiting?.resolve(reply);
    } else if (reply.unavailable) {
      waiting?.reject(new OcrUnavailableException({ cause: new Error(reply.message) }));
    } else {
      waiting?.reject(new Error(reply.message));
    }
  };

  // Un worker que no arranca no contesta nada: todo lo que esperaba falla y el siguiente intento crea otro.
  created.onerror = (event) => {
    event.preventDefault();
    created.terminate();
    worker = null;
    ready = null;
    status = 'no disponible. ' + (event.message || 'el worker del OCR no arranca');
    const cause = new Error(event.message || 'el worker del OCR no arranca');
    pending.forEach((waiting) => waiting.reject(new OcrUnavailableException({ cause })));
    pending.clear();
  };

  worker = created;
  return created;
}

function call(request: OcrRequest & { type: 'warmUp' | 'read' }, transfer: Transferable[] = [], signal?: AbortSignal) {
  return new Promise<Extract<OcrReply, { type: 'done' }>>((resolve, reject) => {
    signal?.throwIfAborted();
    const target = connect();
    pending.set(request.id, { resolve, reject });
    signal?.addEventListener('abort', () => {
      if (pending.delete(request.id)) {
        target.postMessage({ type: 'cancel', id: request.id } satisfies OcrRequest);
        reject(signal.reason as Error);
      }
    });
    target.postMessage(request, transfer);
  });
}

/**
 * Carga el OCR (la primera vez descarga unos 15 MB que luego quedan en caché). Se llama al abrir
 * la página para que esté listo cuando llegue la captura; si falla, la siguiente vez lo reintenta.
 */
export function warmUpEngine(): Promise<void> {
  if (ready === null) {
    status = 'cargando';
    ready = call({ type: 'warmUp', id: nextId++ }).then(
      () => {
        status = 'listo';
      },
      (error: unknown) => {
        ready = null;
        status = 'no disponible. ' + rootMessage(error);
        throw error;
      },
    );
  }

  return ready;
}

/** Lee una captura: la pantalla entera o la ficha ya recortada. */
export async function readCapture(image: RgbaImage, signal?: AbortSignal): Promise<CaptureRead> {
  await warmUpEngine();
  // Se copia: quien llama sigue usando la imagen para los recortes.
  const data = image.data.slice().buffer;
  const reply = await call({ type: 'read', id: nextId++, width: image.width, height: image.height, data }, [data], signal);
  const area = reply.area ?? null;
  return {
    area: area === null ? null : new Box(area.x, area.y, area.width, area.height),
    reading: FichaReading.revive(reply.reading!),
  };
}

/** Para enseñar cuánto falta de la primera descarga, de 0 a 1. Devuelve con qué dejar de escuchar. */
export function onEngineProgress(listener: (fraction: number) => void): () => void {
  progressListeners.add(listener);
  return () => progressListeners.delete(listener);
}

/** Para el informe de diagnóstico: listo, cargando o por qué no está. */
export function engineStatus(): string {
  return status;
}

function rootMessage(error: unknown): string {
  let root = error;
  while (root instanceof Error && root.cause !== undefined) {
    root = root.cause;
  }

  return root instanceof Error ? root.message : String(root);
}
