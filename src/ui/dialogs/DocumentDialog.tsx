import { type ClipboardEvent, type DragEvent, useId } from 'react';
import type { MainViewModel } from '../../app/viewModels/mainViewModel';
import { ReportSheet } from '../../documents/ReportSheet';
import { WarrantSheet } from '../../documents/WarrantSheet';
import { perform } from '../binding';
import { ChargeSearch } from '../Charges';
import { Icon } from '../icons';
import { Modal } from './Modal';

export type DocumentKind = 'report' | 'warrant';

/** El diálogo del informe: lo que se pegue o se suelte con él abierto es su foto. */
export const photoDialog = 'dialog[data-photo]';

/**
 * Un documento en su hoja, como la ventana de escritorio: se edita sobre el papel y se copia o se
 * guarda desde la barra de arriba. Lo que se pega o se suelta dentro no llega a la página.
 */
export function DocumentDialog({ main, kind, onClose }: { main: MainViewModel; kind: DocumentKind; onClose: () => void }) {
  const id = useId();
  const isReport = kind === 'report';
  const model = isReport ? main.report : main.warrant;
  const usePhoto = (image: Blob) => perform(main, main.report.usePhotoAsync(async () => image));

  // La hoja del informe ya recoge lo que se pega en ella; aquí llega lo pegado en la barra.
  const paste = (event: ClipboardEvent) => {
    event.stopPropagation();
    const image = Array.from(event.clipboardData.files).find((file) => file.type.startsWith('image/'));
    if (isReport && image !== undefined) {
      event.preventDefault();
      usePhoto(image);
    }
  };

  // Un archivo soltado en el diálogo nunca abre otra página en la pestaña.
  const dragOver = (event: DragEvent) => {
    event.stopPropagation();
    if (event.dataTransfer.types.includes('Files')) {
      event.preventDefault();
      event.dataTransfer.dropEffect = isReport ? 'copy' : 'none';
    }
  };

  const drop = (event: DragEvent) => {
    event.stopPropagation();
    if (event.dataTransfer.types.includes('Files')) {
      event.preventDefault();
    }

    if (isReport && event.dataTransfer.files.length === 1) {
      usePhoto(event.dataTransfer.files[0]);
    }
  };

  return (
    <Modal
      className="modal document"
      aria-labelledby={`${id}-title`}
      onDismiss={onClose}
      onPaste={paste}
      onDragOver={dragOver}
      onDrop={drop}
      data-photo={isReport ? '' : undefined}
    >
      <div className="document-bar">
        <h2 id={`${id}-title`} className="section">
          {model.title}
        </h2>
        <div className="actions">
          <button
            type="button"
            className="button primary"
            aria-disabled={model.isBusy}
            onClick={() => perform(main, model.copyCommand.execute())}
            title="Copia el documento como imagen para pegarlo con Ctrl+V"
          >
            <Icon name="copy" />
            Copiar imagen
          </button>
          <button
            type="button"
            className="button"
            aria-disabled={model.isBusy}
            onClick={() => perform(main, model.savePdfAsync())}
            title="Guarda el documento como PDF de una página"
          >
            <Icon name="document" />
            Guardar PDF…
          </button>
          <button
            type="button"
            className="button"
            aria-disabled={model.isBusy}
            onClick={() => perform(main, model.savePngAsync())}
            title="Guarda el documento como imagen PNG"
          >
            <Icon name="save" />
            Guardar PNG…
          </button>
          {main.isWarrantNeeded && (
            <button
              type="button"
              className="button"
              aria-disabled={main.report.isBusy || main.warrant.isBusy}
              onClick={() => perform(main, main.saveBothCommand.execute())}
              title="Guarda el Informe TI y la solicitud en la carpeta que elijas"
            >
              <Icon name="documents" />
              Guardar los dos PDF…
            </button>
          )}
        </div>
        <p className="feedback" role="status">
          {model.feedback}
        </p>
        <button type="button" className="button subtle only-icon close" aria-label="Cerrar" title="Cerrar" onClick={onClose}>
          <Icon name="close" />
        </button>
      </div>

      <div className="document-paper">
        {isReport ? (
          <ReportSheet
            data={main.report.toSheetData()}
            editable
            onEdit={(field, value) => main.report.edit(field, value)}
            onPhoto={usePhoto}
          />
        ) : (
          <WarrantSheet
            data={main.warrant.toSheetData()}
            editable
            onEdit={(field, value) => main.warrant.edit(field, value)}
            onCommand={(command, index) => main.warrant.command(command, index)}
            chargeSearch={
              <div className="light">
                <ChargeSearch charges={main.warrant.charges} />
              </div>
            }
          />
        )}
      </div>
    </Modal>
  );
}
