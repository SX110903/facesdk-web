export const Sex = {
  Unknown: 'unknown',
  Male: 'male',
  Female: 'female',
} as const;

export type Sex = (typeof Sex)[keyof typeof Sex];

export const FichaField = {
  Name: 'name',
  Code: 'code',
  Sex: 'sex',
  Age: 'age',
  Ethnicity: 'ethnicity',
  Residence: 'residence',
  ActiveByC: 'activeByC',
  Bolos: 'bolos',
  Arrests: 'arrests',
} as const;

export type FichaField = (typeof FichaField)[keyof typeof FichaField];

export interface FichaInit {
  readonly name?: string;
  /** Código del personaje con almohadilla, por ejemplo "#KQRT". */
  readonly code?: string;
  readonly sex?: Sex;
  readonly age?: number | null;
  /** Lo que la ficha llama "Raza", tal como aparece: "Caucásica", "Hispana"... */
  readonly ethnicity?: string;
  readonly residence?: string;
  readonly activeByC?: number | null;
  readonly bolos?: number | null;
  readonly arrests?: number | null;
  /** Falso cuando la ficha no carga la foto y en su lugar sale "Editar ficha". */
  readonly photoLoaded?: boolean;
}

/** Los datos de la Ficha Gubernamental del MDC que salen en el rol. */
export class Ficha {
  readonly name: string;
  readonly code: string;
  readonly sex: Sex;
  readonly age: number | null;
  readonly ethnicity: string;
  readonly residence: string;
  readonly activeByC: number | null;
  readonly bolos: number | null;
  readonly arrests: number | null;
  readonly photoLoaded: boolean;

  constructor(init: FichaInit = {}) {
    this.name = init.name ?? '';
    this.code = init.code ?? '';
    this.sex = init.sex ?? Sex.Unknown;
    this.age = init.age ?? null;
    this.ethnicity = init.ethnicity ?? '';
    this.residence = init.residence ?? '';
    this.activeByC = init.activeByC ?? null;
    this.bolos = init.bolos ?? null;
    this.arrests = init.arrests ?? null;
    this.photoLoaded = init.photoLoaded ?? true;
  }

  with(changes: FichaInit): Ficha {
    return new Ficha({ ...this, ...changes });
  }

  has(field: FichaField): boolean {
    switch (field) {
      case FichaField.Name:
        return this.name.length > 0;
      case FichaField.Code:
        return this.code.length > 0;
      case FichaField.Sex:
        return this.sex !== Sex.Unknown;
      case FichaField.Age:
        return this.age !== null;
      case FichaField.Ethnicity:
        return this.ethnicity.length > 0;
      case FichaField.Residence:
        return this.residence.length > 0;
      case FichaField.ActiveByC:
        return this.activeByC !== null;
      case FichaField.Bolos:
        return this.bolos !== null;
      case FichaField.Arrests:
        return this.arrests !== null;
    }
  }

  withNumber(field: FichaField, value: number): Ficha {
    switch (field) {
      case FichaField.Age:
      case FichaField.ActiveByC:
      case FichaField.Bolos:
      case FichaField.Arrests:
        return this.with({ [field]: value });
      default:
        throw new RangeError(`${field} no es un campo numérico.`);
    }
  }

  /** Copia en esta ficha el campo indicado de otra. */
  withFieldFrom(other: Ficha, field: FichaField): Ficha {
    return this.with({ [field]: other[field] });
  }
}

const descriptions: Record<FichaField, string> = {
  name: 'el nombre',
  code: 'el código',
  sex: 'el género',
  age: 'la edad',
  ethnicity: 'la raza',
  residence: 'la residencia',
  activeByC: 'los ByC activos',
  bolos: 'los BOLO',
  arrests: 'los arrestos',
};

export class FichaFields {
  static readonly all: readonly FichaField[] = Object.values(FichaField);

  static describe(field: FichaField): string {
    return descriptions[field];
  }
}
