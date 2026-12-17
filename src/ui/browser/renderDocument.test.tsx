// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { loadExportLibraries } from '../../documents/exportPdf';
import './renderDocument';

vi.mock('../../documents/exportPdf', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../documents/exportPdf')>()),
  loadExportLibraries: vi.fn(async () => {}),
}));

// Una pestaña que sigue abierta cuando se publica otra versión ya tiene los suyos y no los busca al guardar.
it('pide con qué se dibujan los documentos en cuanto carga la página', () => {
  expect(loadExportLibraries).not.toHaveBeenCalled();

  window.dispatchEvent(new Event('load'));

  expect(loadExportLibraries).toHaveBeenCalledTimes(1);
});
