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

  constructor(lines: readonly RoleLine[], clipboard: ClipboardAccess, copyFailed: () => void) {
    super();
    this.lines = lines.map((line, i) => new RoleLineViewModel(i + 1, line, clipboard, copyFailed));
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

  /** El primer mensaje listo que aún no se ha copiado. Tras el cuarto, nada. */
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

  // El protagonista es el primer mensaje listo que aún no se ha copiado desde la última lectura.
  private updateNext(): void {
    const next = this.lines.find((line) => line.isReady && !this.copied.has(line.number));
    for (const line of this.lines) {
      line.isNext = line === next;
    }
  }
}
