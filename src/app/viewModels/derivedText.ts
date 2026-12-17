import { Observable, Signal } from './observable';

/**
 * Un texto del documento que se saca de la ficha y la sigue mientras el usuario no lo toque.
 * Si lo cambia a mano, se respeta hasta la siguiente captura.
 */
export class DerivedText extends Observable {
  /** Lo ha cambiado el usuario, no la ficha. */
  readonly edited = new Signal();
  private readonly state = { value: '' };
  private wasEdited = false;

  get value(): string {
    return this.state.value;
  }

  set value(value: string) {
    if (this.change(this.state, 'value', value ?? '')) {
      this.wasEdited = true;
      this.edited.emit();
    }
  }

  follow(value: string): void {
    if (!this.wasEdited) {
      this.change(this.state, 'value', value);
    }
  }

  reset(value: string): void {
    this.wasEdited = false;
    this.change(this.state, 'value', value);
  }
}
