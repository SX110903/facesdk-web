import { ChatText } from './chatText';

const defaultProgram = 'FaceSDK';
const defaultScope = 'estatal';

/** Lo que cambia de un servidor a otro: el nombre del programa y su alcance. */
export class RoleTemplate {
  static readonly default = new RoleTemplate(defaultProgram, defaultScope);

  readonly program: string;

  /** Se usa en "la base de datos a nivel {scope}". */
  readonly scope: string;

  constructor(program: string, scope: string) {
    this.program = orDefault(ChatText.clean(program, 30), defaultProgram);
    this.scope = orDefault(ChatText.clean(scope, 30), defaultScope);
  }

  /** La igualdad por valor del record de escritorio: la página no guarda una plantilla que no cambia. */
  equals(other: RoleTemplate): boolean {
    return this.program === other.program && this.scope === other.scope;
  }
}

function orDefault(value: string, fallback: string): string {
  return value.length > 0 ? value : fallback;
}
