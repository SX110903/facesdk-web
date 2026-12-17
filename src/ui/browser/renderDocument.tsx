import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { ExportableDocument } from '../../app/viewModels/exportableDocument';
import { ReportViewModel } from '../../app/viewModels/reportViewModel';
import type { WarrantRequestViewModel } from '../../app/viewModels/warrantRequestViewModel';
import { renderSheetToPng } from '../../documents/exportImage';
import { ReportSheet } from '../../documents/ReportSheet';
import { WarrantSheet } from '../../documents/WarrantSheet';

/**
 * Dibuja en PNG la hoja de un documento. Se dibuja una hoja aparte, la de la imagen y no la que
 * se edita en pantalla, montada fuera de la vista: con display:none no habría nada que dibujar.
 */
export async function renderDocument(document: ExportableDocument): Promise<Blob> {
  const host = window.document.createElement('div');
  host.setAttribute('aria-hidden', 'true');
  host.inert = true;
  host.style.position = 'fixed';
  host.style.left = '-10000px';
  host.style.top = '0';
  window.document.body.append(host);

  const root = createRoot(host);
  try {
    flushSync(() =>
      root.render(
        document instanceof ReportViewModel ? (
          <ReportSheet data={document.toSheetData()} />
        ) : (
          <WarrantSheet data={(document as WarrantRequestViewModel).toSheetData()} />
        ),
      ),
    );
    return await renderSheetToPng(host.firstElementChild as HTMLElement);
  } finally {
    root.unmount();
    host.remove();
  }
}
