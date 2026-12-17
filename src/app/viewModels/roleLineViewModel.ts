import { FichaFields } from '../../core/fichas/ficha';
import type { RoleLine } from '../../core/roles/roleLine';
import type { ClipboardAccess } from '../platform/clipboard';
import { DelegateCommand } from './delegateCommand';
import { Observable, Signal } from './observable';

const copiedFeedbackMs = 1600;
const fieldList = new Intl.ListFormat('es');

/** Un mensaje del rol listo para copiar y pegarlo en el chat del juego. */
export class RoleLineViewModel extends Observable {
  readonly copied = new Signal();
  readonly copyCommand: DelegateCommand;
  private readonly state = { justCopied: false, isNext: false };
  private copies = 0;

  /** canCopy es lo que decide la página por encima del mensaje, como no copiar mientras lee otra captura. */
  constructor(
    readonly number: number,
    private line: RoleLine,
    private readonly clipboard: ClipboardAccess,
    private readonly copyFailed: () => void,
    canCopy: () => boolean,
  ) {
    super();
    this.copyCommand = new DelegateCommand(() => this.copyAsync(), () => this.isReady && canCopy());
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
    if (this.isReady) {
      return null;
    }

    // «Falta el género», pero «Faltan los arrestos» y «Faltan el género y el código».
    const missing = this.line.missing.map((f) => FichaFields.describe(f));
    const plural = missing.length > 1 || missing[0]!.startsWith('los ');
    return `${plural ? 'Faltan' : 'Falta'} ${fieldList.format(missing)}.`;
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
    if (!this.copyCommand.canExecute()) {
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
