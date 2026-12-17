import type { FichaField } from '../fichas/ficha';

export class RoleLine {
  constructor(
    /** "/me" o "/do". */
    readonly command: string,
    readonly text: string,
    /** Campos que la línea necesita y están vacíos. Salen como [campo] en el texto. */
    readonly missing: readonly FichaField[],
  ) {}

  get isReady(): boolean {
    return this.missing.length === 0;
  }

  get chatMessage(): string {
    return `${this.command} ${this.text}`;
  }

  toString(): string {
    return this.chatMessage;
  }
}
