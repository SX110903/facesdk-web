import { ChargesDatum } from './chargesDatum';
import type { DerivedText } from './derivedText';
import type { EditableField } from './editableField';
import { Female, type FichaForm, Male } from './fichaForm';
import type { MissingDatum } from './missingDatum';
import type { ReportViewModel } from './reportViewModel';
import { TextDatum } from './textDatum';
import type { WarrantRequestViewModel } from './warrantRequestViewModel';

/**
 * Lo que los documentos necesitan y aún no tienen, en el orden en que se pregunta, y adónde va
 * cada dato al rellenarlo. Vacío cuando se pueden generar sin preguntar.
 */
export class MissingData {
  constructor(
    private readonly form: FichaForm,
    private readonly report: ReportViewModel,
    private readonly warrant: WarrantRequestViewModel,
  ) {}

  /** Primero lo del caso, luego lo que no se sacó de la ficha. */
  forReport(): readonly MissingDatum[] {
    return unfilled([...this.reportData(), ...this.fichaData()]);
  }

  /**
   * Lo suyo, el ticket y la coincidencia del informe que cita como primera prueba y, si la
   * ficha no lo ha dado, a quién se busca.
   */
  forWarrant(): readonly MissingDatum[] {
    return unfilled([...this.warrantData(), ...this.recognitionData(), ...this.wantedPersonData()]);
  }

  forBoth(): readonly MissingDatum[] {
    return unfilled([...this.reportData(), ...this.warrantData(), ...this.wantedPersonData(), ...this.fichaData()]);
  }

  private reportData(): MissingDatum[] {
    const report = this.report;
    return [
      new TextDatum('Agente resolutor', 'Nombre [placa]', report.agent, (value) => (report.agent = value)),
      new TextDatum('Solicitante', 'Nombre [placa]', report.requester, (value) => (report.requester = value)),
      ...this.recognitionData(),
    ];
  }

  private recognitionData(): MissingDatum[] {
    const report = this.report;
    return [
      new TextDatum('Ticket', 'Extraordinario / 0147', report.ticket, (value) => (report.ticket = value)),
      new TextDatum('Coincidencia (%)', 'De 0 a 100', report.match, (value) => (report.match = value)),
    ];
  }

  private warrantData(): MissingDatum[] {
    const warrant = this.warrant;
    return [
      new TextDatum('Número de causa', 'Como figura en la causa', warrant.caseNumber, (value) => (warrant.caseNumber = value)),
      new TextDatum('Fiscal solicitante', 'Nombre y apellidos', warrant.prosecutor, (value) => (warrant.prosecutor = value)),
      new TextDatum(
        'Motivo y hechos',
        'Qué pasó, cuándo y dónde, y por qué se pide la detención.',
        warrant.facts,
        (value) => (warrant.facts = value),
        null,
        true,
      ),
      new ChargesDatum('Delitos', warrant.charges),
    ];
  }

  private wantedPersonData(): MissingDatum[] {
    const { form, warrant } = this;
    return [
      new TextDatum(form.name.label, form.hintFor(form.name), warrant.fullName.value, (value) => give(form.name, warrant.fullName, value)),
      new TextDatum(form.code.label, form.hintFor(form.code), warrant.identification.value, (value) =>
        give(form.code, warrant.identification, value),
      ),
    ];
  }

  private fichaData(): MissingDatum[] {
    return this.form.fields.map((field) =>
      field === this.form.gender
        ? new TextDatum(field.label, '', field.value, (value) => (field.value = value), [Male, Female])
        : new TextDatum(field.label, this.form.hintFor(field), field.value, (value) => (field.value = value)),
    );
  }
}

// Un dato que piden los dos documentos se pregunta una sola vez: vale el primero que lo pide.
function unfilled(data: readonly MissingDatum[]): readonly MissingDatum[] {
  const labels = new Set<string>();
  return data.filter((datum) => !datum.isFilled && !labels.has(datum.label) && labels.add(datum.label));
}

// El nombre y el código entran por la ficha, de donde los toman los dos documentos. Si la
// ficha ya los tiene y la solicitud no, es que se borraron en ella a mano: entonces van directos.
function give(field: EditableField, text: DerivedText, value: string): void {
  if (field.value.trim().length === 0) {
    field.value = value;
  }

  if (text.value.trim().length === 0) {
    text.value = value;
  }
}
