import { Confirmation } from '../dialogs/confirmation';
import type { Dialogs, SavedFile } from '../dialogs/dialogs';
import { messageOf } from './exportableDocument';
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
 * navegador no pida permiso dos veces ni se quede uno de los dos sin guardar.
 */
export async function saveBothDocuments({ report, warrant, dialogs, complete, showStatus }: BothDocuments): Promise<void> {
  if (!(await complete())) {
    showStatus('Los dos documentos se generarán cuando tengan todos los datos.', StatusKind.Info);
    return;
  }

  if (!warrant.agreesWithRecognition && !(await dialogs.confirm(personMismatch(warrant)))) {
    showStatus('Revisa el nombre y el código en el informe y en la solicitud antes de guardarlos.', StatusKind.Info);
    return;
  }

  const files: SavedFile[] = [];
  for (const document of [report, warrant]) {
    try {
      files.push({ name: document.suggestedFileName('pdf'), blob: await document.toPdf() });
    } catch (error) {
      document.saveFailed('PDF', error);
      return;
    }
  }

  try {
    if (!(await dialogs.saveFiles(files))) {
      return;
    }
  } catch (error) {
    showStatus('No he podido guardar los PDF: ' + messageOf(error), StatusKind.Error);
    return;
  }

  const [reportName, warrantName] = files.map((file) => file.name);
  report.saved('PDF', reportName);
  warrant.saved('PDF', warrantName);
  if (warrant.needsCorroboration) {
    showStatus(
      'Guardados los dos PDF. La solicitud solo se apoya en el reconocimiento facial, que no es prueba autónoma: añade otra prueba si la tienes.',
      StatusKind.Warning,
    );
  } else {
    showStatus(`Guardados: ${reportName} y ${warrantName}.`, StatusKind.Success);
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
