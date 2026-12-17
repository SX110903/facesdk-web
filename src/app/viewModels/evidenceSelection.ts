import { WarrantRequest } from '../../core/informes/warrantRequest';
import { DelegateCommand } from './delegateCommand';
import { EvidenceKindOption, type EvidenceList } from './evidenceKindOption';
import { EvidenceViewModel } from './evidenceViewModel';
import { Observable, Signal } from './observable';

/** Las pruebas de la solicitud, con el Informe TI siempre en primer lugar, y las casillas de sus tipos. */
export class EvidenceSelection extends Observable implements EvidenceList {
  /** Se ha añadido, quitado o cambiado una prueba. */
  readonly edited = new Signal();

  /** El Informe TI que genera Tai con la solicitud. */
  readonly recognition = new EvidenceViewModel(WarrantRequest.recognitionKind, true);

  readonly kinds: readonly EvidenceKindOption[];
  readonly addCommand = new DelegateCommand(() => this.addEvidence(new EvidenceViewModel('')));
  readonly removeCommand = new DelegateCommand<EvidenceViewModel>((item) => {
    if (item.canRemove) {
      this.removeEvidence(item);
    }
  });

  private readonly list: EvidenceViewModel[] = [];
  private readonly listening = new Map<EvidenceViewModel, () => void>();

  constructor() {
    super();
    this.kinds = WarrantRequest.evidenceKinds.map((kind) => new EvidenceKindOption(kind, this));
    this.list.push(this.recognition);
    this.watch(this.recognition);
    this.renumber();
  }

  get evidence(): readonly EvidenceViewModel[] {
    return this.list;
  }

  /**
   * El reconocimiento facial da un parecido y no vale como prueba única: mientras no haya otra
   * prueba detallada, la solicitud va coja y conviene avisarlo.
   */
  get needsCorroboration(): boolean {
    return !this.list.some((item) => !item.isRecognition && !item.isBlank);
  }

  addEvidence(item: EvidenceViewModel): void {
    this.list.push(item);
    this.watch(item);
    this.onChanged();
  }

  removeEvidence(item: EvidenceViewModel): void {
    const index = this.list.indexOf(item);
    if (index < 0) {
      return;
    }

    this.list.splice(index, 1);
    this.listening.get(item)?.();
    this.listening.delete(item);
    this.onChanged();
  }

  /** Para otro caso: queda solo el Informe TI, sin enlace. */
  clear(): void {
    for (const item of this.list.filter((item) => item.canRemove)) {
      this.removeEvidence(item);
    }

    this.recognition.link = '';
  }

  private watch(item: EvidenceViewModel): void {
    const stopChanges = item.subscribe((property) => {
      if (property === 'kind' || property === 'isBlank') {
        this.refreshState();
      }

      this.notify(`evidence.${property}`);
    });
    const stopEdits = item.edited.add(() => this.edited.emit());
    this.listening.set(item, () => {
      stopChanges();
      stopEdits();
    });
  }

  private onChanged(): void {
    this.notify('evidence');
    this.renumber();
    this.edited.emit();
  }

  private renumber(): void {
    this.list.forEach((item, i) => {
      item.number = i + 1;
    });
    this.refreshState();
  }

  private refreshState(): void {
    for (const option of this.kinds) {
      option.refresh();
    }

    this.notify('needsCorroboration');
  }
}
