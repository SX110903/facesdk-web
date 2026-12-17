import { type Ficha, type FichaField, FichaFields } from '../../core/fichas/ficha';
import type { FichaReading } from '../../core/fichas/fichaReading';
import type { Box } from '../../core/ocr/ocrPage';
import type { RgbaImage } from '../../core/ocr/rgbaImage';
import { RoleGenerator } from '../../core/roles/roleGenerator';
import { RoleTemplate } from '../../core/roles/roleTemplate';
import { DiagnosticReport } from '../diagnostics/diagnosticReport';
import { Confirmation } from '../dialogs/confirmation';
import type { Dialogs, SavedFile } from '../dialogs/dialogs';
import type { ClipboardAccess } from '../platform/clipboard';
import type { SettingsSession } from '../settings/settingsSession';
import { CaptureInput, type FichaCapture, type InputServices } from './captureInput';
import { DelegateCommand } from './delegateCommand';
import { type ExportableDocument, messageOf } from './exportableDocument';
import { Female, FichaForm, Male } from './fichaForm';
import { MissingData } from './missingData';
import type { MissingDatum } from './missingDatum';
import { MissingDataViewModel } from './missingDataViewModel';
import { Observable } from './observable';
import { ReportViewModel } from './reportViewModel';
import type { RoleLineViewModel } from './roleLineViewModel';
import { RoleLines } from './roleLines';
import { saveBothDocuments } from './saveBoth';
import { StatusKind } from './statusKind';
import { WarrantRequestViewModel } from './warrantRequestViewModel';

/** Lo que la página le da al modelo: el OCR, los ajustes y lo que hace falta del navegador. */
export interface MainServices extends InputServices {
  readonly settings: SettingsSession;
  readonly clipboard: ClipboardAccess;
  readonly dialogs: Dialogs;
  /** Dibuja en PNG la hoja de un documento, con los datos de su toSheetData. */
  readonly render: (document: ExportableDocument) => Promise<Blob>;
  /** La foto del informe como data URL para la hoja. */
  readonly photoUrl: (photo: RgbaImage) => string;
  readonly now?: () => Date;
}

const discardWork = new Confirmation(
  '¿Empezar otro documento?',
  'Lo que has escrito y todavía no has copiado ni guardado se va a perder.',
  'Empezar otro',
  'Seguir con este',
);

/**
 * La página entera: la captura, los datos de la ficha, los cuatro mensajes y los documentos.
 * version cambia con cualquier cambio de los campos, los mensajes, el informe o la solicitud.
 */
export class MainViewModel extends Observable {
  private readonly form = new FichaForm();
  readonly name = this.form.name;
  readonly code = this.form.code;
  readonly gender = this.form.gender;
  readonly age = this.form.age;
  readonly ethnicity = this.form.ethnicity;
  readonly residence = this.form.residence;
  readonly activeByC = this.form.activeByC;
  readonly bolos = this.form.bolos;
  readonly arrests = this.form.arrests;
  /** Cada campo con el dato de la ficha del que sale, para marcar sobre la captura lo que hay que revisar. */
  readonly byField = this.form.byField;
  readonly report: ReportViewModel;
  readonly warrant: WarrantRequestViewModel;
  readonly lines: readonly RoleLineViewModel[];
  readonly pasteCommand: DelegateCommand<Blob | null>;
  /** Con el número del mensaje, de «1» a «4»: Ctrl+1 a Ctrl+4. */
  readonly copyLineCommand = new DelegateCommand<string>((number) => this.roles.copy(number));
  readonly dismissWelcomeCommand = new DelegateCommand(() => this.dismissWelcome());
  readonly saveBothCommand = new DelegateCommand(() => this.saveBothAsync());
  readonly newDocumentCommand = new DelegateCommand(() => this.startOverAsync(), () => this.canStartOver);
  /** La carga del OCR que arranca con la página; las pruebas la esperan. */
  readonly engineCheck: Promise<void>;

  private readonly input: CaptureInput;
  private readonly roles: RoleLines;
  private readonly missingData: MissingData;
  private readonly wentOut = new Set<ExportableDocument>();
  private readonly state = {
    photoMissing: false,
    isWarrantNeeded: false,
    showTemplate: false,
    welcomeDismissed: false,
    status: '',
    statusKind: StatusKind.Info as StatusKind,
    fichasRead: 0,
  };
  private filling = false;
  private fieldsTyped = false;

  constructor(private readonly services: MainServices) {
    super();
    const showStatus = (message: string, kind: StatusKind) => this.showStatus(message, kind);
    this.input = new CaptureInput(services, showStatus, (read) => this.onRead(read));
    this.state.status = this.welcome;
    const shared = {
      settings: services.settings,
      clipboard: services.clipboard,
      render: services.render,
      saveFiles: (files: readonly SavedFile[]) => services.dialogs.saveFiles(files),
      showStatus,
      now: services.now ?? (() => new Date()),
    };
    this.report = new ReportViewModel({
      ...shared,
      decode: services.decode,
      photoUrl: services.photoUrl,
      complete: () => this.askAsync(MissingDataViewModel.forReport(this.missingReportData())),
    });
    this.report.useFicha(this.currentFicha());
    this.warrant = new WarrantRequestViewModel(
      { ...shared, complete: () => this.askAsync(MissingDataViewModel.forWarrant(this.missingWarrantData())) },
      this.report,
    );
    this.missingData = new MissingData(this.form, this.report, this.warrant);
    this.roles = new RoleLines(
      new RoleGenerator(this.template).generate(this.currentFicha()),
      services.clipboard,
      () => this.onCopyFailed(),
      () => this.hasFicha,
      () => !this.isReading,
    );
    this.lines = this.roles.lines;
    this.pasteCommand = this.input.pasteCommand;
    this.engineCheck = this.input.engineCheck;
    this.listen();
  }

  get isMale(): boolean {
    return this.gender.value === Male;
  }

  set isMale(value: boolean) {
    if (value) {
      this.gender.value = Male;
    }
  }

  get isFemale(): boolean {
    return this.gender.value === Female;
  }

  set isFemale(value: boolean) {
    if (value) {
      this.gender.value = Female;
    }
  }

  get photoMissing(): boolean {
    return this.state.photoMissing;
  }

  set photoMissing(value: boolean) {
    if (this.change(this.state, 'photoMissing', value)) {
      // Con foto o sin ella el informe es otro: el que hubiera salido ya no vale.
      this.wentOut.clear();
      this.regenerate();
      this.onWorkChanged();
    }
  }

  /** La casilla «Es para una Búsqueda y Captura»: además del informe se prepara la solicitud. */
  get isWarrantNeeded(): boolean {
    return this.state.isWarrantNeeded;
  }

  set isWarrantNeeded(value: boolean) {
    if (this.change(this.state, 'isWarrantNeeded', value)) {
      this.followCase();
      this.onWorkChanged();
    }
  }

  get program(): string {
    return this.template.program;
  }

  set program(value: string) {
    this.changeTemplate(new RoleTemplate(value, this.template.scope));
  }

  get scope(): string {
    return this.template.scope;
  }

  set scope(value: string) {
    this.changeTemplate(new RoleTemplate(this.template.program, value));
  }

  get showTemplate(): boolean {
    return this.state.showTemplate;
  }

  set showTemplate(value: boolean) {
    this.change(this.state, 'showTemplate', value);
  }

  /** La tarjeta de bienvenida pide el agente resolutor una sola vez; se va al rellenarlo o al descartarla. */
  get showWelcome(): boolean {
    return this.report.needsAgent && !this.state.welcomeDismissed;
  }

  get welcomeDismissed(): boolean {
    return this.state.welcomeDismissed;
  }

  /** «Capturar el juego» solo está donde el navegador deja elegir una pantalla o ventana. */
  get canCaptureScreen(): boolean {
    return this.input.canCaptureScreen;
  }

  /** La imagen tal como llegó, para enseñarla. */
  get preview(): Blob | null {
    return this.input.preview;
  }

  /** Los píxeles de la última captura leída, para ampliar junto a cada campo el trozo del que salió. */
  get capture(): RgbaImage | null {
    return this.input.capture;
  }

  get hasPreview(): boolean {
    return this.preview !== null;
  }

  /** De qué recuadro de la captura salió cada dato leído, para marcarlos sobre ella. */
  get sources(): ReadonlyMap<FichaField, Box> {
    return this.input.sources;
  }

  /** La primera descarga del OCR, de 0 a 1. Null cuando no se está descargando. */
  get ocrProgress(): number | null {
    return this.input.ocrProgress;
  }

  get isReading(): boolean {
    return this.input.isReading;
  }

  /** Los números de los mensajes ya copiados de esta ficha. */
  get copiedLines(): ReadonlySet<number> {
    return this.roles.copiedLines;
  }

  /** Cuántas fichas se han leído: tras cada una, la página trae a la vista el siguiente mensaje. */
  get fichasRead(): number {
    return this.state.fichasRead;
  }

  // Un solo botón protagonista por paso: capturar hasta que hay ficha, luego copiar o guardar
  // y, cuando el documento ya ha salido, empezar otro. Mientras se lee una captura, capturar no
  // destaca: aún no se sabe si trae ficha.
  get captureIsPrimary(): boolean {
    return this.canCaptureScreen && !this.hasFicha && !this.isReading;
  }

  get pasteIsPrimary(): boolean {
    return !this.canCaptureScreen && !this.hasFicha && !this.isReading;
  }

  get reportIsPrimary(): boolean {
    return this.hasFicha && !this.isWarrantNeeded && !this.newDocumentIsPrimary;
  }

  get saveBothIsPrimary(): boolean {
    return this.hasFicha && this.isWarrantNeeded && !this.newDocumentIsPrimary;
  }

  get newDocumentIsPrimary(): boolean {
    return this.isFinished && !this.hasPendingWork;
  }

  get status(): string {
    return this.state.status;
  }

  get statusKind(): StatusKind {
    return this.state.statusKind;
  }

  get isSuccess(): boolean {
    return this.statusKind === StatusKind.Success;
  }

  get isWarning(): boolean {
    return this.statusKind === StatusKind.Warning;
  }

  get isError(): boolean {
    return this.statusKind === StatusKind.Error;
  }

  private get welcome(): string {
    return this.canCaptureScreen
      ? 'Pega una captura de la Ficha Gubernamental con Ctrl+V o arrástrala aquí. También puedes capturar la ventana del juego si lo tienes en modo ventana o sin bordes.'
      : 'Pega una captura de la Ficha Gubernamental con Ctrl+V o arrástrala aquí.';
  }

  private get template(): RoleTemplate {
    return this.services.settings.current.template;
  }

  /**
   * Lo escrito a mano que todavía no ha salido de Tai en un mensaje, una copia o un archivo. Con
   * ello, «Nuevo documento» pregunta antes de tirarlo, y el navegador antes de cerrar la pestaña.
   */
  get hasPendingWork(): boolean {
    return this.fieldsTyped || this.report.hasPendingEdits || this.warrant.hasPendingEdits;
  }

  // Ha salido lo que se quería: el informe y, si es para una busca y captura, también la solicitud.
  private get isFinished(): boolean {
    return this.wentOut.has(this.report) && (!this.isWarrantNeeded || this.wentOut.has(this.warrant));
  }

  // Hay ficha en cuanto hay algún dato, leído o escrito a mano. Una captura en la que no se encuentra
  // ninguna no cuenta: no hay mensaje que copiar ni documento que hacer, y toca traer otra.
  private get hasFicha(): boolean {
    return this.form.fields.some((field) => field.value.length > 0);
  }

  private get canStartOver(): boolean {
    return this.hasPreview || this.hasFicha || this.isWarrantNeeded || this.photoMissing || this.wentOut.size > 0 || this.hasPendingWork;
  }

  loadFileAsync(file: File): Promise<void> {
    return this.input.loadFileAsync(file);
  }

  /** Lo pegado con Ctrl+V: la imagen del portapapeles, o null si no traía ninguna. */
  pasteAsync(image: Blob | null): Promise<void> {
    return this.input.pasteAsync(image);
  }

  /** Lee la ventana del juego que elija el usuario; el lector ya busca la ficha dentro. */
  captureScreenAsync(): Promise<void> {
    return this.input.captureScreenAsync();
  }

  /**
   * «Copiar siguiente»: el primer mensaje que aún no se ha copiado de esta ficha. Si le falta un
   * dato, dice cuál y no copia nada: en el chat van en orden. Tras el cuarto, nada.
   */
  async copyNext(): Promise<void> {
    const missing = this.lines.find((line) => line.isNext)?.missingHint;
    if (missing && !this.isReading) {
      this.showStatus(missing, StatusKind.Warning);
      return;
    }

    await this.roles.copyNext();
  }

  /** Ctrl+6: la solicitud como imagen, si el caso la lleva; si no, cómo prepararla. */
  async copyWarrantAsync(): Promise<void> {
    if (!this.isWarrantNeeded) {
      this.showStatus('Para copiar la solicitud, marca antes «Es para una Búsqueda y Captura».', StatusKind.Warning);
      return;
    }

    await this.warrant.copyCommand.execute();
  }

  /** Ctrl+S: el PDF que toca. Con Búsqueda y Captura, los dos; si no, el del informe. */
  async saveAsync(): Promise<void> {
    if (this.isWarrantNeeded) {
      await this.saveBothCommand.execute();
    } else {
      await this.report.savePdfAsync();
    }
  }

  /** «Guardar los dos PDF…»: el informe y la solicitud juntos, cada uno con su nombre. */
  async saveBothAsync(): Promise<void> {
    await saveBothDocuments({
      report: this.report,
      warrant: this.warrant,
      dialogs: this.services.dialogs,
      complete: () => this.askAsync(MissingDataViewModel.forBoth(this.missingDataForBoth())),
      showStatus: (message, kind) => this.showStatus(message, kind),
    });
  }

  /**
   * «Nuevo documento»: deja Tai como recién abierto para el caso siguiente. Lo que se recuerda
   * de una vez para otra (quién firma, quién pide, el fiscal, la plantilla) se queda.
   */
  async startOverAsync(): Promise<void> {
    if (this.hasPendingWork && !(await this.services.dialogs.confirm(discardWork))) {
      return;
    }

    this.input.clear();
    this.filling = true;
    try {
      this.form.clear();
      this.photoMissing = false;
    } finally {
      this.filling = false;
    }

    this.roles.forget();
    this.isWarrantNeeded = false;
    this.report.clear();
    this.warrant.clear();
    this.fieldsTyped = false;
    this.wentOut.clear();
    this.regenerate();
    this.showStatus(this.welcome, StatusKind.Info);
    this.onWorkChanged();
  }

  missingReportData(): readonly MissingDatum[] {
    return this.missingData.forReport();
  }

  missingWarrantData(): readonly MissingDatum[] {
    return this.missingData.forWarrant();
  }

  missingDataForBoth(): readonly MissingDatum[] {
    return this.missingData.forBoth();
  }

  /**
   * Para «Informar de un problema»: el diagnóstico va al portapapeles. Devuelve si se ha copiado;
   * solo entonces abre la página DiagnosticReport.issueUrl, que sin él no tendría nada que pegar.
   */
  async copyProblemReportAsync(): Promise<boolean> {
    const { report, warrant } = this;
    const person = [this.name, this.code, report.firstName, report.lastName, report.id, report.caption, warrant.fullName, warrant.identification];
    try {
      const summary = DiagnosticReport.summary(this.services.engine, this.status, person.map((text) => text.value));
      await this.services.clipboard.writeText(summary);
    } catch {
      this.showStatus('El navegador no ha dejado copiar el diagnóstico. Haz clic en la página y vuelve a probar.', StatusKind.Warning);
      return false;
    }

    this.showStatus('Diagnóstico copiado. Pégalo en el issue que se abre en el navegador; no lleva datos de la ficha.', StatusKind.Success);
    return true;
  }

  /** Un fallo que nadie ha previsto: se cuenta en la barra de estado en vez de dejar la página a medias. */
  showFailure(failure: unknown): void {
    this.showStatus('Algo ha fallado: ' + messageOf(failure) + ' Si vuelve a pasar, usa «Informar de un problema».', StatusKind.Error);
  }

  showStatus(message: string, kind: StatusKind): void {
    this.change(this.state, 'status', message);
    if (this.change(this.state, 'statusKind', kind)) {
      this.notify('isSuccess');
      this.notify('isWarning');
      this.notify('isError');
    }
  }

  private listen(): void {
    this.input.subscribe((property) => {
      this.notify(property);
      if (property === 'preview' || property === 'isReading') {
        this.onWorkChanged();
      }

      // Mientras se lee otra captura, los mensajes aún son de la anterior: los botones de copiar se apagan.
      if (property === 'isReading') {
        this.lines.forEach((line) => line.copyCommand.raiseCanExecuteChanged());
      }
    });
    this.roles.subscribe((property) => this.notify(property));
    this.roles.lineCopied.add(() => {
      this.fieldsTyped = false;
      this.onWorkChanged();
    });
    this.report.subscribe((property) => property === 'needsAgent' && this.notify('showWelcome'));
    this.warrant.subscribe((property) => property === 'caseNumber' && this.followCase());
    for (const document of [this.report, this.warrant]) {
      document.edited.add(() => this.onWorkChanged());
      document.exported.add(() => this.onDocumentWentOut(document));
      this.relay(document, document === this.report ? 'report' : 'warrant');
    }

    for (const [key, field] of this.form.byField) {
      field.edited.add(() => this.onFieldEdited());
      this.relay(field, key);
    }

    this.gender.edited.add(() => {
      this.notify('isMale');
      this.notify('isFemale');
    });
  }

  private onRead({ reading, area, ficha, elapsedMs }: FichaCapture): void {
    this.report.useCapture(ficha, reading.photo);
    this.warrant.useCapture();

    // Otra ficha es otra persona: lo corregido a mano y lo que ya había salido eran de la anterior.
    this.fieldsTyped = false;
    this.wentOut.clear();
    let reviews = 0;
    this.filling = true;
    try {
      reviews = this.form.fill(reading, area);
      this.photoMissing = !reading.ficha.photoLoaded;
    } finally {
      this.filling = false;
    }

    this.roles.forget();
    this.regenerate();
    this.onWorkChanged();

    const seconds = (elapsedMs / 1000).toFixed(1).replace('.', ',');
    if (reading.missingFields.length === FichaFields.all.length) {
      this.showStatus('No encuentro una Ficha Gubernamental en la imagen. Recorta solo la ventana del MDC.', StatusKind.Error);
      return;
    }

    if (reviews > 0) {
      const count = reviews === 1 ? '1 campo' : `${reviews} campos`;
      const advice = noteOnEveryField(reading) ?? `Revisa ${count} en ámbar antes de copiar.`;
      this.showStatus(`Leída en ${seconds} s. ${advice}`, StatusKind.Warning);
    } else {
      this.showStatus(`Leída en ${seconds} s. Echa un vistazo a los datos y copia los mensajes.`, StatusKind.Success);
    }

    this.change(this.state, 'fichasRead', this.state.fichasRead + 1);
  }

  private regenerate(): void {
    if (this.filling) {
      return;
    }

    const ficha = this.currentFicha();
    this.roles.update(new RoleGenerator(this.template).generate(ficha));
    this.report.useFicha(ficha);
    this.warrant.useFicha(ficha);
  }

  private currentFicha(): Ficha {
    return this.form.ficha(!this.photoMissing);
  }

  private changeTemplate(template: RoleTemplate): void {
    if (template.equals(this.template)) {
      return;
    }

    const saved = this.services.settings.update((current) => current.with({ template }));
    this.notify('program');
    this.notify('scope');
    this.regenerate();
    if (!saved) {
      this.showStatus('No he podido guardar la plantilla; se usará hasta que cierres Tai.', StatusKind.Warning);
    }
  }

  private dismissWelcome(): void {
    if (this.change(this.state, 'welcomeDismissed', true)) {
      this.notify('showWelcome');
    }
  }

  // Con la casilla marcada, el informe cita la causa de la solicitud como investigación relacionada.
  private followCase(): void {
    this.report.useCase(this.isWarrantNeeded ? this.warrant.caseNumber : '');
  }

  private onFieldEdited(): void {
    // Un dato corregido a mano cambia los mensajes y los documentos: lo que hubiera salido ya no vale.
    if (!this.filling) {
      this.fieldsTyped = true;
      this.wentOut.clear();
    }

    this.regenerate();
    this.onWorkChanged();
  }

  private onDocumentWentOut(document: ExportableDocument): void {
    this.wentOut.add(document);
    // Lo corregido en la ficha ha salido con el documento.
    this.fieldsTyped = false;
    this.onWorkChanged();
  }

  // Cuánto hay a medias decide qué botón es el protagonista y si queda algo que limpiar.
  private onWorkChanged(): void {
    for (const property of ['hasPreview', 'captureIsPrimary', 'pasteIsPrimary', 'reportIsPrimary', 'saveBothIsPrimary', 'newDocumentIsPrimary']) {
      this.notify(property);
    }

    this.newDocumentCommand.raiseCanExecuteChanged();
  }

  // Lo escrito en el diálogo no toca nada hasta que se acepta; si se deja para luego, no se genera.
  private async askAsync(missing: MissingDataViewModel): Promise<boolean> {
    if (missing.data.length === 0) {
      return true;
    }

    if (!(await this.services.dialogs.askMissingData(missing))) {
      return false;
    }

    missing.apply();
    return true;
  }

  private onCopyFailed(): void {
    this.showStatus(
      'El navegador no ha dejado usar el portapapeles. Haz clic en la página y vuelve a copiar, o selecciona el texto y cópialo con Ctrl+C.',
      StatusKind.Warning,
    );
  }
}

/**
 * Un aviso que llevan todos los campos leídos es de la captura entera, como el de una vista previa
 * pequeña o el de algo encima de la ficha: dicho una vez en la barra de estado se entiende antes que
 * nueve campos en ámbar.
 */
function noteOnEveryField(reading: FichaReading): string | undefined {
  const read = FichaFields.all.filter((field) => reading.ficha.has(field));
  const notesOf = (field: FichaField) => reading.notes.flatMap((note) => (note.field === field ? [note.message] : []));
  return read.length < 2 ? undefined : notesOf(read[0]!).find((message) => read.every((field) => notesOf(field).includes(message)));
}
