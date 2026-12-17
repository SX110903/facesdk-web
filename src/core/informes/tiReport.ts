import { type Ficha, Sex } from '../fichas/ficha';
import { ChatText } from '../roles/chatText';

/**
 * El Informe Técnico TI de reconocimiento facial: los mismos campos y valores de partida que la
 * plantilla de fiscalia-documento, y lo que se puede sacar de la ficha.
 */
export class TiReport {
  static readonly resolverDepartment = 'TI — Reconocimiento Facial';
  static readonly requesterDepartment = 'SADOJ';
  static readonly relatedInvestigation = 'N/A';
  static readonly reason = 'Reconocimiento Facial';
  static readonly study = 'Reconocimiento Facial';
  static readonly studyPlace = 'Laboratorio Interno';
  static readonly resources = 'Sistema ROC, MDC Report, DC., Registro de propiedades de los EE.UU.';

  /** Fecha y hora siempre en UTC+0, como en la web, sea cual sea la hora del equipo. */
  static date(now: Date): string {
    return `${utcDay(now)} ${pad(now.getUTCHours(), 2)}:${pad(now.getUTCMinutes(), 2)} UTC`;
  }

  /** La primera palabra del nombre; el resto es apellido, aunque sea compuesto. */
  static firstName(ficha: Ficha): string {
    return splitName(ficha)[0];
  }

  static lastName(ficha: Ficha): string {
    return splitName(ficha)[1];
  }

  static caption(ficha: Ficha): string {
    return ChatText.clean(`${ficha.name} ${ficha.code}`);
  }

  static observations(ficha: Ficha): string {
    const sex = ficha.sex === Sex.Male ? 'masculino' : ficha.sex === Sex.Female ? 'femenino' : '[género]';

    return (
      `Ficha Gubernamental del MDC: ${or(ficha.name, '[nombre]')}, ${or(ficha.code, '[código]')}, ${sex}, ` +
      `${count(ficha.age, 'año', 'años')}, ${or(ficha.ethnicity.toLowerCase(), '[raza]')}, ` +
      `residencia ${or(ficha.residence, '[residencia]')}. Constan ${count(ficha.activeByC, 'ByC activo', 'ByC activos')}, ` +
      `${count(ficha.bolos, 'BOLO', 'BOLO')} y ${count(ficha.arrests, 'arresto', 'arrestos')}. ` +
      'El reconocimiento facial no es prueba autónoma: la identificación se debe corroborar con otros elementos.'
    );
  }
}

/** El día en UTC como dd/MM/yyyy, igual que el formato invariante de escritorio. */
export function utcDay(now: Date): string {
  return `${pad(now.getUTCDate(), 2)}/${pad(now.getUTCMonth() + 1, 2)}/${pad(now.getUTCFullYear(), 4)}`;
}

function pad(value: number, width: number): string {
  return String(value).padStart(width, '0');
}

function splitName(ficha: Ficha): [first: string, last: string] {
  const name = ChatText.clean(ficha.name);
  const space = name.indexOf(' ');
  return space < 0 ? [name, ''] : [name.slice(0, space), name.slice(space + 1)];
}

function or(value: string, placeholder: string): string {
  const clean = ChatText.clean(value);
  return clean.length > 0 ? clean : placeholder;
}

function count(value: number | null, singular: string, plural: string): string {
  if (value === null) {
    return `[?] ${plural}`;
  }

  return value === 1 ? `1 ${singular}` : `${value} ${plural}`;
}
