import { loadExportLibraries, pngToPdf } from '../../documents/exportPdf';
import type { FileTarget, SavedFile, SaveTarget } from '../dialogs/dialogs';
import type { ClipboardAccess } from '../platform/clipboard';
import type { SettingsSession } from '../settings/settingsSession';
import type { UserSettings } from '../settings/userSettings';
import { DelegateCommand } from './delegateCommand';
import { Observable, Signal } from './observable';
import { type ShowStatus, StatusKind } from './statusKind';

/** Las frases que cambian de un documento a otro. copiedIncomplete lleva un {0} donde va lo que falta. */
export interface Wording {
  readonly hint: string;
  readonly copied: string;
  readonly copiedIncomplete: string;
  /** Cuando el navegador no deja copiar la imagen y se descarga en su lugar. */
  readonly downloaded: string;
  readonly pending: string;
  readonly saveTitle: string;
}

/** Lo que un documento necesita de la página. */
export interface DocumentServices {
  readonly settings: SettingsSession;
  readonly clipboard: ClipboardAccess;
  /** Dibuja la hoja del documento en PNG, con los datos de su toSheetData. */
  readonly render: (document: ExportableDocument) => Promise<Blob>;
  /** El saveFiles de Dialogs: dónde guardar, o null si el usuario cierra el selector. */
  readonly saveFiles: (files: readonly SavedFile[]) => Promise<SaveTarget | null>;
  readonly showStatus: ShowStatus;
  /** Pide lo que le falte al documento. False si el usuario lo deja para luego. */
  readonly complete: () => Promise<boolean>;
  readonly now: () => Date;
}

// Los caracteres que Windows no admite en un nombre de archivo, el sistema más estricto de los que
// descargan, y los de control o formato invisibles, o los que no son caracteres, que puede traer un
// texto pegado: Chrome no deja crear en una carpeta un archivo que los lleve.
const invalidFileNameChars = /[<>:"/\\|?*\p{Cc}\p{Cf}\p{Noncharacter_Code_Point}]/gu;

/**
 * Un documento que sale de Tai como imagen: se copia al portapapeles o se guarda en PNG o en PDF.
 * Antes de generarlo pide lo que le falte y después cuenta lo que ha pasado, en la barra de
 * estado y junto al propio documento.
 */
export abstract class ExportableDocument extends Observable {
  /** Se ha copiado o guardado: el documento ya ha salido de Tai. */
  readonly exported = new Signal();

  /** El usuario ha escrito o cambiado algo del caso. */
  readonly edited = new Signal();

  readonly copyCommand: DelegateCommand;
  private readonly status = { feedback: '', busy: false };
  private pendingEdits = false;

  protected constructor(
    protected readonly services: DocumentServices,
    private readonly wording: Wording,
  ) {
    super();
    this.status.feedback = wording.hint;
    this.copyCommand = new DelegateCommand(() => this.copyAsync());
  }

  /** El título con el que queda registrado el PDF. */
  abstract get title(): string;

  /** Lo último que ha pasado al copiar o guardar, para enseñarlo junto al documento. */
  get feedback(): string {
    return this.status.feedback;
  }

  /**
   * Hay algo escrito para este caso que todavía no ha salido en una copia ni en un archivo:
   * lo que se perdería al empezar otro documento.
   */
  get hasPendingEdits(): boolean {
    return this.pendingEdits;
  }

  /** El rótulo del botón de guardar: «Guardar el informe». */
  get saveTitle(): string {
    return this.wording.saveTitle;
  }

  /** Se está copiando o guardando: hasta que acabe, sus botones de copiar y guardar se apagan. */
  get isBusy(): boolean {
    return this.status.busy;
  }

  /** El nombre que se propone al guardar, con la extensión del formato elegido. */
  abstract suggestedFileName(extension: string): string;

  /** Deja el documento como al abrir Tai para empezar otro caso. Lo que se recuerda entre usos se queda. */
  clear(): void {
    this.clearCase();
    this.pendingEdits = false;
    this.change(this.status, 'feedback', this.wording.hint);
  }

  /** Pide lo que le falte al documento. False si el usuario lo deja para luego. */
  async completeAsync(): Promise<boolean> {
    if (await this.services.complete()) {
      return true;
    }

    this.tell(this.wording.pending, StatusKind.Info);
    return false;
  }

  /** La hoja en PNG, con la hora de ahora si no se ha escrito otra. */
  toPng(): Promise<Blob> {
    this.refresh();
    return this.services.render(this);
  }

  async toPdf(): Promise<Blob> {
    return pngToPdf(await this.toPng(), this.title);
  }

  /** Pide lo que falte, pregunta dónde, dibuja el PNG y lo guarda allí. False si no ha salido. */
  savePngAsync(): Promise<boolean> {
    return this.saveAsync('PNG', 'png', () => this.toPng());
  }

  savePdfAsync(): Promise<boolean> {
    return this.saveAsync('PDF', 'pdf', () => this.toPdf());
  }

  /**
   * Dibuja el PDF y lo escribe en el sitio que ya se ha elegido, como hace «Guardar los dos PDF…»
   * con cada documento. Cuenta cómo ha ido. False si no ha salido.
   */
  writePdfAsync(file: FileTarget): Promise<boolean> {
    return this.writeAsync('PDF', file, () => this.toPdf());
  }

  async copyAsync(): Promise<void> {
    await ExportableDocument.whileBusy([this], () => this.copyNowAsync());
  }

  /**
   * Deja los documentos ocupados mientras dura lo que se hace con ellos, para que un segundo clic,
   * o el atajo de copiar, no empiece otra copia u otro archivo de uno de ellos mientras sale el
   * primero. Si alguno ya está ocupado, no hace nada.
   */
  static async whileBusy<T>(documents: readonly ExportableDocument[], work: () => Promise<T>): Promise<T | undefined> {
    if (documents.some((document) => document.isBusy)) {
      return undefined;
    }

    documents.forEach((document) => document.change(document.status, 'busy', true, 'isBusy'));
    try {
      return await work();
    } finally {
      documents.forEach((document) => document.change(document.status, 'busy', false, 'isBusy'));
    }
  }

  /** Lo que cambia justo antes de dibujar, como la hora del documento. */
  protected refresh(): void {}

  /** Lo que le falta, listo para una frase («el ticket y la coincidencia»), o vacío. */
  protected abstract missing(): string;

  /** Borra lo que es de este caso y devuelve a su valor de partida lo que lo tenga. */
  protected abstract clearCase(): void;

  /** Como change, para lo que escribe el usuario de cada caso: además lo apunta como pendiente de salir. */
  protected setCaseData<S extends object, K extends keyof S & string>(state: S, key: K, value: S[K]): boolean {
    if (!this.change(state, key, value)) {
      return false;
    }

    this.markEdited();
    return true;
  }

  /** Los ajustes en uso: quién firma, quién pide, el fiscal… */
  protected get settings(): UserSettings {
    return this.services.settings.current;
  }

  /** Lo que se recuerda entre usos no es del caso: se guarda y no queda pendiente de salir. */
  protected remember(changed: UserSettings, ...properties: string[]): void {
    if (changed.equals(this.settings)) {
      return;
    }

    if (!this.services.settings.update(() => changed)) {
      this.tell('No he podido guardar tus datos; se usarán hasta que cierres Tai.', StatusKind.Warning);
    }

    for (const property of properties) {
      this.notify(property);
    }
  }

  protected markEdited(): void {
    this.pendingEdits = true;
    this.edited.emit();
  }

  protected tell(message: string, kind: StatusKind): void {
    this.change(this.status, 'feedback', message);
    this.services.showStatus(message, kind);
  }

  protected static enumerate(names: readonly string[]): string {
    return names.length <= 1 ? (names[0] ?? '') : names.slice(0, -1).join(', ') + ' y ' + names[names.length - 1];
  }

  /** Un nombre de archivo sin los caracteres que el sistema no admite. */
  protected static fileName(name: string, extension: string): string {
    return name.trim().replace(invalidFileNameChars, '') + '.' + extension;
  }

  private async saveAsync(format: string, extension: string, make: () => Promise<Blob>): Promise<boolean> {
    return (await ExportableDocument.whileBusy([this], () => this.saveNowAsync(format, extension, make))) ?? false;
  }

  // Primero dónde y luego el dibujo, como en escritorio: el selector solo se abre nada más hacer
  // clic, y dibujar la hoja puede tardar más de lo que el navegador espera. Pero con qué dibujar
  // tiene que estar ya cargado: Chrome deja vacío el archivo elegido en cuanto se elige, y si
  // luego no llegara, se quedaría así.
  private async saveNowAsync(format: string, extension: string, make: () => Promise<Blob>): Promise<boolean> {
    if (!(await this.completeAsync())) {
      return false;
    }

    let target: SaveTarget | null;
    try {
      await loadExportLibraries();
      target = await this.services.saveFiles([{ name: this.suggestedFileName(extension) }]);
    } catch (error) {
      this.saveFailed(format, error);
      return false;
    }

    if (target === null) {
      return false;
    }

    return this.writeAsync(format, target.files[0], make);
  }

  private async writeAsync(format: string, file: FileTarget, make: () => Promise<Blob>): Promise<boolean> {
    try {
      await file.write(await make());
    } catch (error) {
      this.saveFailed(format, error, file.emptied ? file.name : undefined);
      return false;
    }

    this.saved(format, file.name);
    return true;
  }

  private async copyNowAsync(): Promise<void> {
    if (!(await this.completeAsync())) {
      return;
    }

    let outcome: 'copied' | 'downloaded';
    try {
      outcome = await this.services.clipboard.writeImage(this.toPng(), this.suggestedFileName('png'));
    } catch (error) {
      this.tell('No he podido copiar la imagen: ' + messageOf(error), StatusKind.Error);
      return;
    }

    const missing = this.missing();
    if (outcome === 'downloaded') {
      this.tell(this.wording.downloaded + (missing.length > 0 ? ` Le falta ${missing}.` : ''), StatusKind.Warning);
    } else {
      this.tell(
        missing.length > 0 ? this.wording.copiedIncomplete.replace('{0}', missing) : this.wording.copied,
        missing.length > 0 ? StatusKind.Warning : StatusKind.Success,
      );
    }

    this.onExported();
  }

  /** Cuenta que el documento ha salido en un archivo, con el nombre con el que ha quedado. */
  private saved(format: string, shownName: string): void {
    const missing = this.missing();
    this.tell(
      missing.length > 0 ? `${format} guardado, pero le falta ${missing}.` : `${format} guardado: ` + shownName,
      missing.length > 0 ? StatusKind.Warning : StatusKind.Success,
    );
    this.onExported();
  }

  // Lo que tenía un archivo vaciado al elegirlo ya no está: quien lo sobrescribía tiene que saberlo.
  private saveFailed(format: string, error: unknown, emptied?: string): void {
    const where = emptied === undefined ? '' : ` en «${emptied}», que se ha quedado vacío`;
    this.tell(`No he podido guardar el ${format}${where}: ` + messageOf(error), StatusKind.Error);
  }

  private onExported(): void {
    this.pendingEdits = false;
    this.exported.emit();
  }
}

export function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
