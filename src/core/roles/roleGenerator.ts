import { type Ficha, FichaField, Sex } from '../fichas/ficha';
import { ChatText } from './chatText';
import { RoleLine } from './roleLine';
import { RoleTemplate } from './roleTemplate';

/**
 * Escribe los cuatro mensajes del reconocimiento facial (/me, /do, /me, /do) con los
 * datos de la ficha. Cada uno es una sola línea para pegar en el chat.
 */
export class RoleGenerator {
  constructor(private readonly template: RoleTemplate = RoleTemplate.default) {}

  generate(ficha: Ficha): readonly RoleLine[] {
    return [this.extractFrame(ficha), this.runComparison(), this.saveResult(ficha), RoleGenerator.showFicha(ficha)];
  }

  private extractFrame(ficha: Ficha): RoleLine {
    const slots = new Slots();
    const subject =
      ficha.sex === Sex.Female
        ? 'de la sujeta'
        : ficha.sex === Sex.Male
          ? 'del sujeto'
          : slots.missing(FichaField.Sex, 'del sujeto');

    return slots.line(
      '/me',
      `abre el clip en la laptop, lo pausa en el rostro ${subject} y extrae el fotograma como imagen. ` +
        `Inicia el programa ${this.template.program} y sube la imagen de ${slots.text(FichaField.Code, ficha.code)} ` +
        'en un archivo codificado en TIFF al programa.',
    );
  }

  private runComparison(): RoleLine {
    return new Slots().line(
      '/do',
      `${this.template.program} comenzaría a comparar todos los rostros con la base de datos a nivel ${this.template.scope}. ` +
        'La pantalla iría indicando 30%... 60%... 80%... 100%. ROSTRO ENCONTRADO. ' +
        'Se ha encontrado una similitud con un rostro en la base de datos.',
    );
  }

  // Si la ficha no carga la foto no hay nada con qué comparar el fotograma.
  private saveResult(ficha: Ficha): RoleLine {
    return new Slots().line(
      '/me',
      ficha.photoLoaded
        ? `abre la ficha que devuelve el programa, compara su foto con el fotograma, guarda ambos en la carpeta de la causa y cierra ${this.template.program}.`
        : `abre la ficha que devuelve el programa, la guarda junto al fotograma en la carpeta de la causa y cierra ${this.template.program}.`,
    );
  }

  private static showFicha(ficha: Ficha): RoleLine {
    const slots = new Slots();

    const sex =
      ficha.sex === Sex.Male
        ? 'masculino'
        : ficha.sex === Sex.Female
          ? 'femenino'
          : slots.missing(FichaField.Sex, '[género]');

    const age = slots.count(FichaField.Age, ficha.age, 'año', 'años');
    const ethnicity = slots.text(FichaField.Ethnicity, ficha.ethnicity.toLowerCase());
    const byc = slots.count(FichaField.ActiveByC, ficha.activeByC, 'ByC activo', 'ByC activos');
    const bolos = slots.count(FichaField.Bolos, ficha.bolos, 'BOLO', 'BOLO');
    const arrests = slots.count(FichaField.Arrests, ficha.arrests, 'arresto', 'arrestos');

    return slots.line(
      '/do',
      `La Ficha Gubernamental mostraría: ${slots.text(FichaField.Name, ficha.name)}, ${slots.text(FichaField.Code, ficha.code)}, ` +
        `${sex}, ${age}, ${ethnicity}, residencia ${slots.text(FichaField.Residence, ficha.residence)}. ` +
        `Constaría ${byc}, ${bolos} y ${arrests}. Archivos guardados en la carpeta de la causa.`,
    );
  }
}

const placeholders: Record<FichaField, string> = {
  name: '[nombre]',
  code: '[código]',
  sex: '[género]',
  age: '[edad]',
  ethnicity: '[raza]',
  residence: '[residencia]',
  activeByC: '[ByC]',
  bolos: '[BOLO]',
  arrests: '[arrestos]',
};

/** Rellena los huecos de una línea y apunta los que se quedan vacíos. */
class Slots {
  private readonly missingFields: FichaField[] = [];

  text(field: FichaField, value: string): string {
    const clean = ChatText.clean(value);
    return clean.length > 0 ? clean : this.missing(field, placeholders[field]);
  }

  count(field: FichaField, value: number | null, singular: string, plural: string): string {
    if (value === null) {
      return this.missing(field, `[?] ${plural}`);
    }

    return value === 1 ? `1 ${singular}` : `${value} ${plural}`;
  }

  missing(field: FichaField, shown: string): string {
    if (!this.missingFields.includes(field)) {
      this.missingFields.push(field);
    }

    return shown;
  }

  line(command: string, text: string): RoleLine {
    return new RoleLine(command, text, this.missingFields);
  }
}
