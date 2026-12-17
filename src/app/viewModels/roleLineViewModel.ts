import { FichaFields } from '../../core/fichas/ficha';
import type { RoleLine } from '../../core/roles/roleLine';
import type { ClipboardAccess } from '../platform/clipboard';
import { DelegateCommand } from './delegateCommand';
import { Observable, Signal } from './observable';

const copiedFeedbackMs = 1600;

/** Un mensaje del rol listo para copiar y pegarlo en el chat del juego. */
export class RoleLineViewModel extends Observable {
  readonly copied = new Signal();
  readonly copyCommand: DelegateCommand;
  private readonly state = { justCopied: false, isNext: false };
  private copies = 0;

  constructor(
    readonly number: number,
    private line: RoleLine,
    private readonly clipboard: ClipboardAccess,
    private readonly copyFailed: () => void,
  ) {
    super();
    this.copyCommand = new DelegateCommand(() => this.copyAsync(), () => this.isReady);
  }

  get shortcut(): string {
    return `Ctrl+${this.number}`;
  }

  get command(): string {
    return this.line.command;
  }

  get isDo(): boolean {
    return this.line.command === '/do';
  }

  get text(): string {
    return this.line.text;
  }

  get isReady(): boolean {
    return this.line.isReady;
  }

  get length(): number {
    return this.line.chatMessage.length;
  }

  get missingHint(): string | null {
    return this.isReady ? null : 'Falta ' + this.line.missing.map((f) => FichaFields.describe(f)).join(', ') + '.';
  }

  get justCopied(): boolean {
    return this.state.justCopied;
  }

  /** El siguiente que toca copiar: su botón es el protagonista hasta que se copie. */
  get isNext(): boolean {
    return this.state.isNext;
  }

  set isNext(value: boolean) {
    this.change(this.state, 'isNext', value);
  }

  update(line: RoleLine): void {
    this.line = line;
    for (const property of ['command', 'isDo', 'text', 'isReady', 'length', 'missingHint']) {
      this.notify(property);
    }

    this.copyCommand.raiseCanExecuteChanged();
  }

  async copyAsync(): Promise<void> {
    if (!this.isReady) {
      return;
    }

    try {
      await this.clipboard.writeText(this.line.chatMessage);
    } catch {
      this.copyFailed();
      return;
    }

    this.copied.emit();
    this.showCopied();
  }

  // Si se copia otra vez antes de que pase el tiempo, la confirmación se alarga en vez de parpadear.
  private showCopied(): void {
    const copy = ++this.copies;
    this.change(this.state, 'justCopied', true);
    setTimeout(() => {
      if (copy === this.copies) {
        this.change(this.state, 'justCopied', false);
      }
    }, copiedFeedbackMs);
  }
}
