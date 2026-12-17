import { Ficha, FichaField, Sex } from '../../core/fichas/ficha';
import type { FichaReading } from '../../core/fichas/fichaReading';
import { Box } from '../../core/ocr/ocrPage';
import { EditableField } from './editableField';

export const Male = 'Masculino';
export const Female = 'Femenino';

const maxInt = 2 ** 31 - 1;

/** Los datos de la ficha en el formulario, en su orden, y el paso de la ficha leída al formulario y vuelta. */
export class FichaForm {
  readonly name = new EditableField('Nombre');
  readonly code = new EditableField('Código');
  readonly gender = new EditableField('Género');
  readonly age = new EditableField('Edad');
  readonly ethnicity = new EditableField('Raza');
  readonly residence = new EditableField('Residencia');
  readonly activeByC = new EditableField('ByC activos');
  readonly bolos = new EditableField('BOLO');
  readonly arrests = new EditableField('Arrestos');

  /** Cada campo con el dato de la ficha del que sale. */
  readonly byField: ReadonlyMap<FichaField, EditableField> = new Map([
    [FichaField.Name, this.name],
    [FichaField.Code, this.code],
    [FichaField.Sex, this.gender],
    [FichaField.Age, this.age],
    [FichaField.Ethnicity, this.ethnicity],
    [FichaField.Residence, this.residence],
    [FichaField.ActiveByC, this.activeByC],
    [FichaField.Bolos, this.bolos],
    [FichaField.Arrests, this.arrests],
  ]);

  get fields(): readonly EditableField[] {
    return [...this.byField.values()];
  }

  /**
   * Pone lo leído con la primera nota de cada campo. El código enseña siempre de dónde salió,
   * porque una letra mal leída no se nota; los demás, solo si hay que revisarlos. area es dónde
   * estaba la ficha en la captura. Devuelve cuántos campos hay que revisar.
   */
  fill(reading: FichaReading, area: Box | null): number {
    const notes = new Map<FichaField, string>();
    for (const note of reading.notes) {
      if (note.field !== null && !notes.has(note.field)) {
        notes.set(note.field, note.message);
      }
    }

    const values = textsOf(reading.ficha);
    for (const [field, editable] of this.byField) {
      const source = reading.sources.get(field);
      const shown = source !== undefined && (field === FichaField.Code || notes.has(field)) ? onCapture(source, area) : null;
      editable.fill(values[field], notes.get(field) ?? null, shown);
    }

    return notes.size;
  }

  clear(): void {
    for (const field of this.fields) {
      field.fill('', null);
    }
  }

  /** La ficha tal como está ahora en el formulario, con lo corregido a mano. */
  ficha(photoLoaded: boolean): Ficha {
    return new Ficha({
      name: this.name.value,
      code: normalizeCode(this.code.value),
      sex: this.gender.value === Male ? Sex.Male : this.gender.value === Female ? Sex.Female : Sex.Unknown,
      age: numberOf(this.age.value),
      ethnicity: this.ethnicity.value,
      residence: this.residence.value,
      activeByC: numberOf(this.activeByC.value),
      bolos: numberOf(this.bolos.value),
      arrests: numberOf(this.arrests.value),
      photoLoaded,
    });
  }

  /** El ejemplo que se enseña al pedir el campo cuando falta. */
  hintFor(field: EditableField): string {
    if (field === this.code) {
      return '#ABCD';
    }

    return [this.age, this.activeByC, this.bolos, this.arrests].includes(field) ? 'Un número' : 'Como sale en la ficha';
  }
}

/** Un recuadro de la ficha recortada, llevado a la captura entera. */
export function onCapture(box: Box, area: Box | null): Box {
  return area === null ? box : new Box(box.x + area.x, box.y + area.y, box.width, box.height);
}

function textsOf(ficha: Ficha): Record<FichaField, string> {
  return {
    [FichaField.Name]: ficha.name,
    [FichaField.Code]: ficha.code,
    [FichaField.Sex]: ficha.sex === Sex.Male ? Male : ficha.sex === Sex.Female ? Female : '',
    [FichaField.Age]: text(ficha.age),
    [FichaField.Ethnicity]: ficha.ethnicity,
    [FichaField.Residence]: ficha.residence,
    [FichaField.ActiveByC]: text(ficha.activeByC),
    [FichaField.Bolos]: text(ficha.bolos),
    [FichaField.Arrests]: text(ficha.arrests),
  };
}

function normalizeCode(text: string): string {
  const code = text.trim().toUpperCase();
  return code.length === 0 || code.startsWith('#') ? code : '#' + code;
}

// Solo cifras, como el int.TryParse de escritorio: ni signo ni espacios por dentro.
function numberOf(text: string): number | null {
  const digits = text.trim();
  const n = Number(digits);
  return /^\d+$/.test(digits) && n <= maxInt ? n : null;
}

function text(number: number | null): string {
  return number === null ? '' : String(number);
}
