import { DerivedText } from './derivedText';
import { Observable, Signal } from './observable';

/** Una prueba de la solicitud: de qué tipo es, dónde está subida y qué acredita. */
export class EvidenceViewModel extends Observable {
  /** El usuario ha cambiado el tipo, el enlace o la descripción. */
  readonly edited = new Signal();

  /** Lo que dice la prueba. La del Informe TI se escribe sola mientras no se toque. */
  readonly description = new DerivedText();

  private readonly state: { number: number; kind: string; link: string };

  /** isRecognition: el Informe TI que genera Tai con la solicitud; va siempre y no se puede quitar. */
  constructor(
    kind: string,
    readonly isRecognition: boolean = false,
  ) {
    super();
    this.state = { number: 0, kind, link: '' };
    this.description.subscribe(() => this.notify('isBlank'));
    this.description.edited.add(() => this.edited.emit());
  }

  get canRemove(): boolean {
    return !this.isRecognition;
  }

  /** El puesto que ocupa entre las pruebas, empezando por 1. Lo pone la solicitud. */
  get number(): number {
    return this.state.number;
  }

  set number(value: number) {
    if (this.change(this.state, 'number', value)) {
      this.notify('heading');
    }
  }

  get kind(): string {
    return this.state.kind;
  }

  set kind(value: string) {
    if (this.change(this.state, 'kind', value ?? '')) {
      this.notify('heading');
      this.notify('isBlank');
      this.edited.emit();
    }
  }

  get link(): string {
    return this.state.link;
  }

  set link(value: string) {
    if (this.change(this.state, 'link', value ?? '')) {
      this.notify('isBlank');
      this.edited.emit();
    }
  }

  /** El rótulo de su tarjeta: el tipo, o «Prueba 2» mientras no se elija. */
  get heading(): string {
    return this.state.kind.trim().length > 0 ? this.state.kind : `Prueba ${this.state.number}`;
  }

  get isBlank(): boolean {
    return (
      this.state.kind.trim().length === 0 &&
      this.state.link.trim().length === 0 &&
      this.description.value.trim().length === 0
    );
  }
}
