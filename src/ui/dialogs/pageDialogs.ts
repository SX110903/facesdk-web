import type { Confirmation } from '../../app/dialogs/confirmation';
import type { Dialogs, SavedFile, SaveTarget } from '../../app/dialogs/dialogs';
import type { MissingDataViewModel } from '../../app/viewModels/missingDataViewModel';
import { Observable } from '../../app/viewModels/observable';
import { saveFiles } from '../browser/saveFiles';

/** Una pregunta de los modelos que espera respuesta en un diálogo de la página. */
export type DialogRequest =
  | { readonly kind: 'confirm'; readonly confirmation: Confirmation; readonly resolve: (answer: boolean) => void }
  | { readonly kind: 'missing'; readonly data: MissingDataViewModel; readonly resolve: (answer: boolean) => void };

/**
 * Los diálogos de la página, como los ve un modelo: cada pregunta espera en cola hasta que
 * DialogHost la enseña y el usuario contesta.
 */
export class PageDialogs extends Observable implements Dialogs {
  private readonly queue: DialogRequest[] = [];

  /** La pregunta que se está enseñando. Null si no hay ninguna. */
  get current(): DialogRequest | null {
    return this.queue[0] ?? null;
  }

  askMissingData(data: MissingDataViewModel): Promise<boolean> {
    return new Promise((resolve) => this.enqueue({ kind: 'missing', data, resolve }));
  }

  confirm(confirmation: Confirmation): Promise<boolean> {
    return new Promise((resolve) => this.enqueue({ kind: 'confirm', confirmation, resolve }));
  }

  saveFiles(files: readonly SavedFile[]): Promise<SaveTarget | null> {
    return saveFiles(files);
  }

  /** La respuesta a la pregunta que se está enseñando. */
  answer(answer: boolean): void {
    const request = this.queue.shift();
    this.notify('current');
    request?.resolve(answer);
  }

  private enqueue(request: DialogRequest): void {
    this.queue.push(request);
    this.notify('current');
  }
}
