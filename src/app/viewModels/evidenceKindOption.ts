import { EvidenceViewModel } from './evidenceViewModel';
import { Observable } from './observable';

/** Las pruebas de la solicitud, como las ve una casilla: cuáles hay y cómo añadir o quitar. */
export interface EvidenceList {
  readonly evidence: readonly EvidenceViewModel[];
  addEvidence(item: EvidenceViewModel): void;
  removeEvidence(item: EvidenceViewModel): void;
}

/**
 * Una casilla de «Tipos de pruebas a presentar». Como en la web de la fiscalía, marcarla añade
 * una prueba de ese tipo para detallarla y desmarcarla quita las que haya.
 */
export class EvidenceKindOption extends Observable {
  constructor(
    readonly name: string,
    private readonly list: EvidenceList,
  ) {
    super();
  }

  get isChecked(): boolean {
    return this.list.evidence.some((item) => item.kind === this.name);
  }

  set isChecked(value: boolean) {
    if (value === this.isChecked) {
      return;
    }

    if (value) {
      this.list.addEvidence(new EvidenceViewModel(this.name));
      return;
    }

    for (const item of this.list.evidence.filter((item) => item.kind === this.name)) {
      this.list.removeEvidence(item);
    }
  }

  /** Las pruebas han cambiado por otro lado: la casilla vuelve a mirar si hay alguna de su tipo. */
  refresh(): void {
    this.notify('isChecked');
  }
}
