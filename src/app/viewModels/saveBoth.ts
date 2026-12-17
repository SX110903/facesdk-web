import { Confirmation } from '../dialogs/confirmation';
import type { Dialogs, SaveTarget } from '../dialogs/dialogs';
import { ExportableDocument, messageOf } from './exportableDocument';
import type { ReportViewModel } from './reportViewModel';
import { type ShowStatus, StatusKind } from './statusKind';
import type { WarrantRequestViewModel } from './warrantRequestViewModel';

export interface BothDocuments {
  readonly report: ReportViewModel;
  readonly warrant: WarrantRequestViewModel;
  readonly dialogs: Dialogs;
  /** Pide de una vez lo que les falte a los dos. False si el usuario lo deja para luego. */
  readonly complete: () => Promise<boolean>;
  readonly showStatus: ShowStatus;
}

/**
 * Guarda juntos el informe y la solicitud en PDF. Van en una sola petición para que el
 * navegador no pida permiso dos veces. Mientras se guardan, ninguno de los dos se copia ni se
 * guarda por su cuenta.
 */
export async function saveBothDocuments(both: BothDocuments): Promise<void> {
  await ExportableDocument.whileBusy([both.report, both.warrant], () => save(both));
}

async function save({ report, warrant, dialogs, complete, showStatus }: BothDocuments): Promise<void> {
  if (!(await complete())) {
    showStatus('Los dos documentos se generarán cuando tengan todos los datos.', StatusKind.Info);
    return;
  }

  if (!warrant.agreesWithRecognition && !(await dialogs.confirm(personMismatch(warrant)))) {
    showStatus('Revisa el nombre y el código en el informe y en la solicitud antes de guardarlos.', StatusKind.Info);
    return;
  }

  // La carpeta se elige antes de dibujar nada, como en escritorio: el selector solo se abre nada
  // más hacer clic, y dibujar las dos hojas puede tardar más de lo que el navegador espera.
  let target: SaveTarget | null;
  try {
    target = await dialogs.saveFiles([report, warrant].map((document) => ({ name: document.suggestedFileName('pdf') })));
  } catch (error) {
    showStatus('No he podido guardar los PDF: ' + messageOf(error), StatusKind.Error);
    return;
  }

  if (target === null) {
    return;
  }

  const [reportFile, warrantFile] = target.files;
  if (!(await report.writePdfAsync(reportFile))) {
    return;
  }

  if (!(await warrant.writePdfAsync(warrantFile))) {
    showStatus('Solo se ha guardado el informe. ' + warrant.feedback, StatusKind.Error);
    return;
  }

  const place = target.folder === null ? '' : ` en «${target.folder}»`;
  if (warrant.needsCorroboration) {
    showStatus(
      `Guardados los dos PDF${place}. La solicitud solo se apoya en el reconocimiento facial, que no es prueba autónoma: añade otra prueba si la tienes.`,
      StatusKind.Warning,
    );
  } else {
    showStatus(`Guardados${place}: ${reportFile.name} y ${warrantFile.name}.`, StatusKind.Success);
  }
}

function personMismatch(warrant: WarrantRequestViewModel): Confirmation {
  return new Confirmation(
    'El informe y la solicitud no nombran a la misma persona',
    `El informe dice «${warrant.recognitionPerson}» y la solicitud, «${warrant.person}». ` +
      'Si el nombre o el código no coinciden de un documento a otro, no queda claro a quién se busca.',
    'Guardar de todos modos',
    'Revisar',
  );
}
