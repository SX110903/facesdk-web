import type { Box } from '../../core/ocr/ocrPage';
import { Observable, Signal } from './observable';

/** Un dato de la ficha en el formulario: lo leído por OCR y lo que corrija el usuario. */
export class EditableField extends Observable {
  readonly edited = new Signal();
  private readonly state = { value: '', note: null as string | null, source: null as Box | null };

  constructor(readonly label: string) {
    super();
  }

  get value(): string {
    return this.state.value;
  }

  set value(value: string) {
    if (this.change(this.state, 'value', value ?? '')) {
      // Si el usuario lo toca, se entiende que ya lo ha revisado.
      this.setNote(null);
      this.edited.emit();
    }
  }

  /** Por qué conviene revisar el campo. Null si está bien. */
  get note(): string | null {
    return this.state.note;
  }

  get needsReview(): boolean {
    return this.state.note !== null;
  }

  /**
   * Dónde estaba el dato en la captura, para enseñarlo ampliado al lado: el OCR se equivoca
   * sobre todo en lo que no se ve bien. Null si no hay nada que enseñar.
   */
  get source(): Box | null {
    return this.state.source;
  }

  /** Pone lo leído de la captura con su nota. Escribir en value, en cambio, la borra. */
  fill(value: string, note: string | null, source: Box | null = null): void {
    if (this.change(this.state, 'value', value)) {
      this.edited.emit();
    }

    this.setNote(note);
    this.change(this.state, 'source', source);
  }

  private setNote(note: string | null): void {
    if (this.change(this.state, 'note', note)) {
      this.notify('needsReview');
    }
  }
}
