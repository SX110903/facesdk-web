import { describe, expect, it, vi } from 'vitest';
import { FichaField } from '../../core/fichas/ficha';
import { FichaReader } from '../../core/fichas/fichaReader';
import { MdcCapture } from '../../core/fichas/mdcCapture';
import { Box } from '../../core/ocr/ocrPage';
import { noFrame, wholeScreen } from '../platform/screenCapture';
import { pngOf, sampleCapture, Workbench } from '../testing/workbench';
import { StatusKind } from './statusKind';

/** Como avisa la captura de la pantalla de lo que ha pasado: con el nombre del error. */
const failure = (name: string) => Object.assign(new Error('Sin captura.'), { name });

describe('Capture input', () => {
  it('marks where each datum was on the capture, and zooms the code and what needs review', async () => {
    const capture = new MdcCapture({ name: 'Iker' });
    const bench = Workbench.withCapture(capture);
    bench.engine.area = new Box(40, 30, 1100, 400);
    await bench.readSampleAsync();

    const reading = FichaReader.read(capture.toPage());
    const name = reading.sources.get(FichaField.Name)!;
    expect(bench.main.sources.get(FichaField.Name)).toEqual(new Box(name.x + 40, name.y + 30, name.width, name.height));
    expect(bench.main.code.source).toEqual(bench.main.sources.get(FichaField.Code));
    expect(bench.main.name.needsReview).toBe(true);
    expect(bench.main.name.source).toEqual(bench.main.sources.get(FichaField.Name));
    expect(bench.main.age.source).toBeNull();
    expect(bench.main.capture?.width).toBe(1185);
  });

  it('shows the first download of the OCR until it is loaded', async () => {
    const bench = Workbench.withCapture();
    bench.engine.progress(0.25);
    expect(bench.main.ocrProgress).toBe(0.25);

    await bench.main.engineCheck;

    expect(bench.main.ocrProgress).toBeNull();
  });

  it('captures the screen and reads the ficha in it', async () => {
    const bench = new Workbench({ screen: { grab: async () => pngOf(sampleCapture()) } });
    expect(bench.main.canCaptureScreen).toBe(true);
    expect(bench.main.captureIsPrimary).toBe(true);
    expect(bench.main.status).toContain('capturar la ventana del juego si lo tienes en modo ventana o sin bordes');

    await bench.main.captureScreenAsync();

    expect(bench.main.name.value).toBe('Iker Soto');
    expect(bench.main.captureIsPrimary).toBe(false);
  });

  it('closing the screen picker leaves everything as it was', async () => {
    const bench = new Workbench({ screen: { grab: async () => null } });
    const welcome = bench.main.status;

    await bench.main.captureScreenAsync();

    expect(bench.main.hasPreview).toBe(false);
    expect(bench.main.status).toBe(welcome);
    expect(bench.engine.calls).toBe(0);
  });

  it('says how to capture by hand when the browser does not let it', async () => {
    const bench = new Workbench({
      screen: {
        grab: () => Promise.reject(new DOMException('Could not start video source', 'NotReadableError')),
      },
    });

    await bench.main.captureScreenAsync();

    expect(bench.main.statusKind).toBe(StatusKind.Error);
    expect(bench.main.status).toBe('No he podido capturar la pantalla. Usa Win+Mayús+S y luego Ctrl+V.');
  });

  it('asks for the game window when the screen picked is the one Tai is on', async () => {
    const bench = new Workbench({ screen: { grab: () => Promise.reject(failure(wholeScreen)) } });

    await bench.main.captureScreenAsync();

    expect(bench.main.statusKind).toBe(StatusKind.Warning);
    expect(bench.main.status).toBe(
      'Has elegido la pantalla entera, y en ella sale Tai y no el juego. Elige la ventana del juego o usa Win+Mayús+S y luego Ctrl+V.',
    );
    expect(bench.engine.calls).toBe(0);
  });

  it('a game window that sends no image is told to go windowed or borderless', async () => {
    const bench = new Workbench({ screen: { grab: () => Promise.reject(failure(noFrame)) } });

    await bench.main.captureScreenAsync();

    expect(bench.main.statusKind).toBe(StatusKind.Error);
    expect(bench.main.status).toBe(
      'No ha llegado ninguna imagen del juego. A pantalla completa no la manda mientras estás en el navegador: ponlo en modo ventana o sin bordes, o usa Win+Mayús+S y luego Ctrl+V.',
    );
  });

  it('a newer capture wins over the one still being read', async () => {
    const bench = Workbench.withCapture();
    const read = vi.spyOn(bench.engine, 'read');
    let open = () => {};
    bench.engine.gate = new Promise((resolve) => (open = resolve));
    const first = bench.readSampleAsync();
    await bench.engine.started;
    expect(bench.main.isReading).toBe(true);

    bench.engine.gate = null;
    await bench.readSampleAsync(300);
    // El OCR deja la lectura vieja en vez de terminarla para nada.
    expect(read.mock.calls[0][1]?.aborted).toBe(true);
    const name = bench.main.name.value;
    bench.main.name.value = 'Otro Nombre';
    open();
    await first;

    expect(name).toBe('Iker Soto');
    expect(bench.main.name.value).toBe('Otro Nombre');
    expect(bench.main.isReading).toBe(false);
  });

  it('a capture that cannot be read marks nothing on it, and the zooms stay on the one the data came from', async () => {
    const bench = Workbench.withCapture();
    await bench.readSampleAsync();
    const read = bench.main.capture;
    vi.spyOn(bench.engine, 'read').mockRejectedValueOnce(new Error('Sin memoria.'));

    await bench.readSampleAsync(300);

    expect(bench.main.status).toBe('No he podido leer la captura: Sin memoria.');
    expect(bench.main.sources.size).toBe(0);
    expect(bench.main.name.value).toBe('Iker Soto');
    expect(bench.main.capture).toBe(read);
    expect(bench.main.code.source).not.toBeNull();
  });

  it('the download goes away also when its read is dropped by «Nuevo documento»', async () => {
    const bench = Workbench.withCapture();
    await bench.main.engineCheck;
    let open = () => {};
    bench.engine.gate = new Promise((resolve) => (open = resolve));
    const reading = bench.readSampleAsync();
    await bench.engine.started;
    bench.engine.progress(0.5);

    await bench.main.startOverAsync();
    open();
    await reading;

    expect(bench.main.ocrProgress).toBeNull();
  });
});
