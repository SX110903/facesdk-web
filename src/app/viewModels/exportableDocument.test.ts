import { describe, expect, it, vi } from 'vitest';
import { Ficha, Sex } from '../../core/fichas/ficha';
import { Workbench } from '../testing/workbench';
import { StatusKind } from './statusKind';

// Como una pestaña abierta antes de publicar otra versión: los archivos con jsPDF y html2canvas ya no están.
const gone = 'Failed to fetch dynamically imported module: /assets/jspdf.es.min-DRc0mXiv.js';
vi.mock('../../documents/exportPdf', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../documents/exportPdf')>()),
  loadExportLibraries: () => Promise.reject(new TypeError(gone)),
}));

const dario = new Ficha({
  name: 'Dario Fuentes',
  code: '#PLMX',
  sex: Sex.Male,
  age: 21,
  ethnicity: 'Caucásica',
  residence: 'Adams',
  activeByC: 0,
  bolos: 0,
  arrests: 6,
});

describe('ExportableDocument', () => {
  // Chrome deja vacío el archivo elegido en cuanto se elige: si luego no se pudiera dibujar, se quedaría así.
  it('says it cannot save before asking where, when what draws the documents is not there', async () => {
    const bench = Workbench.withCapture();
    bench.report.useFicha(dario);
    bench.report.agent = 'Ana Ruiz [1234]';
    bench.report.ticket = '4821';
    bench.report.match = '97 %';
    let asked = 0;
    bench.dialogs.save = () => {
      asked++;
      return true;
    };

    expect(await bench.report.savePdfAsync()).toBe(false);

    expect(asked).toBe(0);
    expect(bench.main.status).toBe('No he podido guardar el PDF: ' + gone);
    expect(bench.main.statusKind).toBe(StatusKind.Error);
  });
});
