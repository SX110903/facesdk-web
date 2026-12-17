import { ChatText } from '../roles/chatText';
import { utcDay } from './tiReport';

/**
 * La Solicitud de Orden de Busca y Captura: los mismos apartados y valores de partida que la
 * plantilla de fiscalia-documento, y lo que se puede decir del reconocimiento facial que la acompaña.
 */
export class WarrantRequest {
  static readonly legalBasis =
    'Art. 28 de la Constitución de San Andreas, garantizando los derechos del Art. 11.3 y Art. 19 (asistencia letrada y proceso justo).';

  static readonly court = 'Los Santos Courts - Tribunal de Justicia';
  static readonly signPlace = 'Los Santos';

  /** El tipo de prueba con el que entra el Informe TI, que no está entre los de la web. */
  static readonly recognitionKind = 'Informe Técnico TI';

  static readonly evidenceKinds: readonly string[] = [
    'Fotografía del sujeto',
    'Video de identificación',
    'Informe policial',
    'Testimonios',
    'Antecedentes penales',
    'Documentos de identidad',
  ];

  /** La fecha de la firma, en UTC+0 como todo lo que fecha Tai. */
  static signDate(now: Date): string {
    return utcDay(now);
  }

  /**
   * Lo que la solicitud dice del Informe TI. Habla de similitud y no de identificación porque
   * el programa da un parecido, que es lo mismo que consta en el propio informe.
   */
  static recognitionSummary(ticket: string, date: string, match: string, name: string, code: string): string {
    return (
      `Informe Técnico TI de reconocimiento facial, ticket ${or(ticket, '[ticket]')}, del ${or(date, '[fecha]')}: ` +
      `similitud del ${percent(match)} con la Ficha Gubernamental del MDC de ${or(name, '[nombre]')}, ${or(code, '[código]')}. ` +
      'Se adjunta.'
    );
  }
}

// La coincidencia se escribe como «97», «97%» o «97 %»: en el texto sale siempre igual.
function percent(match: string): string {
  const number = ChatText.clean(match).replace(/%+$/, '').trimEnd();
  return number.length > 0 ? `${number} %` : '[coincidencia] %';
}

function or(value: string, placeholder: string): string {
  const clean = ChatText.clean(value);
  return clean.length > 0 ? clean : placeholder;
}
