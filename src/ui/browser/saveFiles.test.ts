// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { saveFiles } from './saveFiles';

const report = 'Informe TI Dario Fuentes #PLMX.pdf';
const warrant = 'Solicitud de Busca y Captura Dario Fuentes #PLMX.pdf';
const pdf = new Blob(['%PDF-1.3'], { type: 'application/pdf' });

// Un archivo de los selectores de Chrome: apunta lo que se escribe en él.
function handle(name: string, written: string[]) {
  return {
    name,
    createWritable: async () => ({ write: async () => void written.push(name), close: async () => {} }),
  };
}

describe('saveFiles', () => {
  let downloads: string[];

  beforeEach(() => {
    downloads = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      downloads.push(this.download);
    });
    // jsdom no hace direcciones de blobs.
    Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:documento'), revokeObjectURL: vi.fn() });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    Reflect.deleteProperty(window, 'showSaveFilePicker');
    Reflect.deleteProperty(window, 'showDirectoryPicker');
  });

  function picker(name: 'showSaveFilePicker' | 'showDirectoryPicker', open: (options: unknown) => Promise<unknown>) {
    const spy = vi.fn(open);
    Object.defineProperty(window, name, { value: spy, configurable: true });
    return spy;
  }

  it('pregunta dónde guardar antes de escribir nada y da el nombre que se elige allí', async () => {
    const written: string[] = [];
    const ask = picker('showSaveFilePicker', async () => handle('caso-4821.pdf', written));

    const target = await saveFiles([{ name: report }]);

    expect(ask).toHaveBeenCalledWith({
      suggestedName: report,
      types: [{ description: 'Documento PDF', accept: { 'application/pdf': ['.pdf'] } }],
    });
    expect(written).toEqual([]);
    expect(target!.folder).toBeNull();
    expect(target!.files.map((file) => file.name)).toEqual(['caso-4821.pdf']);

    await target!.files[0].write(pdf);
    expect(written).toEqual(['caso-4821.pdf']);
  });

  it('varios archivos van a la carpeta elegida, y dice cuál es', async () => {
    const written: string[] = [];
    const created: string[] = [];
    picker('showDirectoryPicker', async () => ({
      name: 'Casos',
      getFileHandle: async (name: string) => {
        created.push(name);
        if (name === warrant) {
          throw new TypeError('Name is not allowed.');
        }

        return handle(name, written);
      },
    }));

    const target = await saveFiles([{ name: report }, { name: warrant }]);

    expect(target!.folder).toBe('Casos');
    expect(created).toEqual([]);
    await target!.files[0].write(pdf);
    await expect(target!.files[1].write(pdf)).rejects.toThrow('Name is not allowed.');
    expect(written).toEqual([report]);
    expect(downloads).toEqual([]);
  });

  it('cerrar el selector no es guardar', async () => {
    picker('showSaveFilePicker', () => Promise.reject(new DOMException('The user aborted a request.', 'AbortError')));

    expect(await saveFiles([{ name: report }])).toBeNull();
    expect(downloads).toEqual([]);
  });

  it('si el selector ya no cuenta el clic, los archivos se descargan', async () => {
    picker('showDirectoryPicker', () =>
      Promise.reject(new DOMException('Must be handling a user gesture to show a file picker.', 'SecurityError')),
    );

    const target = await saveFiles([{ name: report }, { name: warrant }]);

    expect(target!.folder).toBeNull();
    expect(downloads).toEqual([]);
    for (const file of target!.files) {
      await file.write(pdf);
    }

    expect(downloads).toEqual([report, warrant]);
  });

  // Como un segundo «Guardar…» con el primer selector todavía abierto.
  it('cualquier otra negativa del selector no descarga nada y se cuenta', async () => {
    picker('showSaveFilePicker', () => Promise.reject(new DOMException('File picker already active.', 'NotAllowedError')));

    await expect(saveFiles([{ name: report }])).rejects.toThrow('File picker already active.');
    expect(downloads).toEqual([]);
  });

  it('sin selectores, como en Firefox, el archivo se descarga con el nombre propuesto', async () => {
    const target = await saveFiles([{ name: report }]);

    expect(target!.files.map((file) => file.name)).toEqual([report]);
    await target!.files[0].write(pdf);
    expect(downloads).toEqual([report]);
  });
});
