import type { RoleLine } from '../../core/roles/roleLine';
import type { ClipboardAccess } from '../platform/clipboard';
import { Observable, Signal } from './observable';
import { RoleLineViewModel } from './roleLineViewModel';

/** Los cuatro mensajes del rol y cuáles se han copiado ya de la ficha actual. */
export class RoleLines extends Observable {
  /** Se ha copiado un mensaje. */
  readonly lineCopied = new Signal();
  readonly lines: readonly RoleLineViewModel[];
  private copied: ReadonlySet<number> = new Set();

  /**
   * hasFicha dice si hay una ficha de la que copiar: sin ella, ningún mensaje es el siguiente.
   * canCopy, si se puede copiar ahora: mientras se lee otra captura, no.
   */
  constructor(
    lines: readonly RoleLine[],
    clipboard: ClipboardAccess,
    copyFailed: () => void,
    private readonly hasFicha: () => boolean,
    canCopy: () => boolean,
  ) {
    super();
    this.lines = lines.map((line, i) => new RoleLineViewModel(i + 1, line, clipboard, copyFailed, canCopy));
    for (const line of this.lines) {
      line.copied.add(() => this.onCopied(line));
      this.relay(line, 'lines');
    }

    this.updateNext();
  }

  /** Los números de los mensajes ya copiados. */
  get copiedLines(): ReadonlySet<number> {
    return this.copied;
  }

  update(lines: readonly RoleLine[]): void {
    lines.forEach((line, i) => this.lines[i].update(line));
    this.updateNext();
  }

  /** Con el número del mensaje como texto, de «1» a «4», como llega de Ctrl+1 a Ctrl+4. */
  copy(number: string): Promise<void> {
    const n = /^\d+$/.test(number) ? Number(number) : 0;
    return n >= 1 && n <= this.lines.length ? this.lines[n - 1].copyAsync() : Promise.resolve();
  }

  /** El primer mensaje que aún no se ha copiado, si está listo. Tras el cuarto, nada. */
  async copyNext(): Promise<void> {
    await this.lines.find((line) => line.isNext)?.copyAsync();
  }

  /** Otra ficha: todos los mensajes vuelven a estar por copiar. */
  forget(): void {
    this.setCopied(new Set());
  }

  private onCopied(line: RoleLineViewModel): void {
    this.setCopied(new Set([...this.copied, line.number]));
    this.lineCopied.emit();
  }

  private setCopied(copied: ReadonlySet<number>): void {
    this.copied = copied;
    this.notify('copiedLines');
    this.updateNext();
  }

  // El protagonista es el primer mensaje que aún no se ha copiado desde la última lectura, esté listo
  // o no: en el chat van en orden, y si le falta un dato se dice cuál en vez de saltárselo.
  private updateNext(): void {
    const next = this.hasFicha() ? this.lines.find((line) => !this.copied.has(line.number)) : undefined;
    for (const line of this.lines) {
      line.isNext = line === next;
    }
  }
}
