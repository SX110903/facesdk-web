import type { Ficha } from '../../core/fichas/ficha';
import { WarrantRequest } from '../../core/informes/warrantRequest';
import { ChatText } from '../../core/roles/chatText';
import type { WarrantCommand, WarrantField, WarrantSheetData } from '../../documents/sheetData';
import { ChargeSelection } from './chargeSelection';
import { DerivedText } from './derivedText';
import { EvidenceSelection } from './evidenceSelection';
import type { EvidenceViewModel } from './evidenceViewModel';
import { type DocumentServices, ExportableDocument, type Wording } from './exportableDocument';
import type { ReportViewModel } from './reportViewModel';
import { commandWarrant, editWarrant, warrantSheetData } from './warrantSheet';

const phrases: Wording = {
  hint: 'Haz clic en cualquier texto de la solicitud para cambiarlo.',
  copied: 'Solicitud copiada como imagen. Pégala con Ctrl+V donde la entregues.',
  copiedIncomplete: 'Solicitud copiada, pero le falta {0}. Pégala con Ctrl+V.',
  downloaded: 'El navegador no ha dejado copiar la solicitud: la he descargado en PNG.',
  pending: 'La solicitud se generará cuando tenga todos los datos.',
  saveTitle: 'Guardar la solicitud',
};

const derivedNames = ['date', 'signDate', 'fullName', 'identification', 'lastAddress'] as const;

/**
 * La Solicitud de Orden de Busca y Captura, con la plantilla de fiscalia-documento. Acompaña a
 * un Informe TI y toma de él el nombre y el código, para que los dos documentos digan siempre lo
 * mismo. El fiscal, el tribunal y el lugar se recuerdan; la causa, los hechos y los delitos son
 * de cada caso y se conservan al cambiar de ficha, porque una causa puede tener varios buscados.
 */
export class WarrantRequestViewModel extends ExportableDocument {
  static readonly evidenceKindNames: readonly string[] = WarrantRequest.evidenceKinds;

  readonly date = new DerivedText();
  readonly signDate = new DerivedText();
  readonly fullName = new DerivedText();
  readonly identification = new DerivedText();
  readonly lastAddress = new DerivedText();
  readonly charges = new ChargeSelection();
  private readonly proofs = new EvidenceSelection();
  readonly evidenceKinds = this.proofs.kinds;
  readonly addEvidenceCommand = this.proofs.addCommand;
  readonly removeEvidenceCommand = this.proofs.removeCommand;
  private readonly caseData = {
    caseNumber: '',
    legalBasis: WarrantRequest.legalBasis,
    alias: '',
    birthDate: '',
    nationality: '',
    facts: '',
    detention: true,
    homeSearch: false,
    alerts: false,
  };

  constructor(
    services: DocumentServices,
    private readonly recognition: ReportViewModel,
  ) {
    super(services, phrases);
    this.proofs.edited.add(() => this.markEdited());
    this.proofs.subscribe((property) => this.notify(property));
    this.charges.changed.add(() => this.markEdited());
    this.relay(this.charges, 'charges');
    for (const name of derivedNames) {
      this[name].edited.add(() => this.markEdited());
      this.relay(this[name], name);
    }

    for (const text of [this.fullName, this.identification]) {
      text.subscribe(() => this.notifyAgreement());
    }

    // El informe repite los avisos de sus textos, así que con escucharlo a él basta.
    recognition.subscribe(() => this.followRecognition());
    this.followRecognition();
    this.resetDates();
  }

  get title(): string {
    return 'Solicitud de Orden de Busca y Captura';
  }

  get prosecutor(): string {
    return this.settings.prosecutor;
  }

  set prosecutor(value: string) {
    this.remember(this.settings.with({ prosecutor: value ?? '' }), 'prosecutor', 'needsProsecutor');
  }

  get court(): string {
    return this.settings.court;
  }

  set court(value: string) {
    this.remember(this.settings.with({ court: value ?? '' }), 'court', 'needsProsecutor');
  }

  get signPlace(): string {
    return this.settings.signPlace;
  }

  set signPlace(value: string) {
    this.remember(this.settings.with({ signPlace: value ?? '' }), 'signPlace', 'needsProsecutor');
  }

  get needsProsecutor(): boolean {
    return this.prosecutor.trim().length === 0;
  }

  get caseNumber(): string {
    return this.caseData.caseNumber;
  }

  set caseNumber(value: string) {
    this.setCaseData(this.caseData, 'caseNumber', value ?? '');
  }

  get legalBasis(): string {
    return this.caseData.legalBasis;
  }

  set legalBasis(value: string) {
    this.setCaseData(this.caseData, 'legalBasis', value ?? '');
  }

  get alias(): string {
    return this.caseData.alias;
  }

  set alias(value: string) {
    this.setCaseData(this.caseData, 'alias', value ?? '');
  }

  get birthDate(): string {
    return this.caseData.birthDate;
  }

  set birthDate(value: string) {
    this.setCaseData(this.caseData, 'birthDate', value ?? '');
  }

  get nationality(): string {
    return this.caseData.nationality;
  }

  set nationality(value: string) {
    this.setCaseData(this.caseData, 'nationality', value ?? '');
  }

  get facts(): string {
    return this.caseData.facts;
  }

  set facts(value: string) {
    this.setCaseData(this.caseData, 'facts', value ?? '');
  }

  /** Detención y puesta a disposición del tribunal: lo que se pide siempre. */
  get detention(): boolean {
    return this.caseData.detention;
  }

  set detention(value: boolean) {
    this.setCaseData(this.caseData, 'detention', value);
  }

  /** Autorización de allanamiento para localizar a la persona. */
  get homeSearch(): boolean {
    return this.caseData.homeSearch;
  }

  set homeSearch(value: boolean) {
    this.setCaseData(this.caseData, 'homeSearch', value);
  }

  /** Emisión de alertas a las unidades policiales. */
  get alerts(): boolean {
    return this.caseData.alerts;
  }

  set alerts(value: boolean) {
    this.setCaseData(this.caseData, 'alerts', value);
  }

  /** Las pruebas, con el Informe TI siempre en primer lugar. */
  get evidence(): readonly EvidenceViewModel[] {
    return this.proofs.evidence;
  }

  /** Solo con el reconocimiento facial, que no es prueba autónoma, la solicitud va coja. */
  get needsCorroboration(): boolean {
    return this.proofs.needsCorroboration;
  }

  /** A quién nombra la solicitud: «Marta Ibáñez Cano #ZT4R». */
  get person(): string {
    return `${this.fullName.value.trim()} ${this.identification.value.trim()}`.trim();
  }

  /** A quién nombra el informe que la acompaña. */
  get recognitionPerson(): string {
    return `${this.recognitionName} ${this.recognition.id.value.trim()}`.trim();
  }

  /**
   * La solicitud y el informe nombran a la misma persona. Dejan de hacerlo cuando el nombre o
   * el código se cambian a mano en uno de los dos, y entonces ya no queda claro a quién se busca.
   */
  get agreesWithRecognition(): boolean {
    return this.person.toLowerCase() === this.recognitionPerson.toLowerCase();
  }

  private get recognitionName(): string {
    return `${this.recognition.firstName.value} ${this.recognition.lastName.value}`.trim();
  }

  suggestedFileName(extension: string): string {
    return ExportableDocument.fileName(`Solicitud de Busca y Captura ${this.fullName.value} ${this.identification.value}`, extension);
  }

  /** El último domicilio conocido es la residencia de la ficha mientras no se escriba otro. */
  useFicha(ficha: Ficha): void {
    this.lastAddress.follow(ChatText.clean(ficha.residence));
  }

  /**
   * Otra ficha es otra persona: su nombre, su código, su domicilio y lo que solo se sabía de la
   * anterior vuelven a empezar. La causa, los hechos, los delitos y las demás pruebas se quedan.
   */
  useCapture(): void {
    this.change(this.caseData, 'alias', '');
    this.change(this.caseData, 'birthDate', '');
    this.change(this.caseData, 'nationality', '');
    this.forgetPerson();
    this.followRecognition();
  }

  toSheetData(): WarrantSheetData {
    return warrantSheetData(this);
  }

  /** Un dato cambiado en la hoja: por su nombre o, en las listas, por su posición. */
  edit(field: WarrantField, value: string): void {
    editWarrant(this, field, value);
  }

  /** Un botón de la hoja: quitar un delito o una prueba por su posición, o añadir una prueba. */
  command(command: WarrantCommand, index?: number): void {
    commandWarrant(this, command, index);
  }

  // La fecha es la del día en que se genera, salvo que se haya escrito otra a mano.
  protected override refresh(): void {
    const today = WarrantRequest.signDate(this.services.now());
    this.date.follow(today);
    this.signDate.follow(today);
  }

  protected clearCase(): void {
    this.caseNumber = '';
    this.legalBasis = WarrantRequest.legalBasis;
    this.facts = '';
    this.detention = true;
    this.homeSearch = false;
    this.alerts = false;
    this.charges.clear();
    this.proofs.clear();
    this.useCapture();
    this.resetDates();
  }

  protected missing(): string {
    const missing: string[] = [];
    const addIfEmpty = (value: string, name: string) => {
      if (value.trim().length === 0) {
        missing.push(name);
      }
    };

    addIfEmpty(this.caseNumber, 'el número de causa');
    addIfEmpty(this.prosecutor, 'el fiscal solicitante');
    addIfEmpty(this.fullName.value, 'el nombre');
    addIfEmpty(this.identification.value, 'el código');
    addIfEmpty(this.facts, 'el motivo');
    if (!this.charges.hasAny) {
      missing.push('los delitos');
    }

    return ExportableDocument.enumerate(missing);
  }

  private forgetPerson(): void {
    this.fullName.reset('');
    this.identification.reset('');
    this.lastAddress.reset('');
    this.proofs.recognition.description.reset('');
  }

  // El nombre y el código son los del informe: así no pueden salir distintos en un documento y en otro.
  private followRecognition(): void {
    const name = this.recognitionName;
    const report = this.recognition;
    this.fullName.follow(name);
    this.identification.follow(report.id.value);
    this.proofs.recognition.description.follow(
      WarrantRequest.recognitionSummary(report.ticket, report.date.value, report.match, name, report.id.value),
    );
    this.notifyAgreement();
  }

  private notifyAgreement(): void {
    this.notify('person');
    this.notify('recognitionPerson');
    this.notify('agreesWithRecognition');
  }

  private resetDates(): void {
    const today = WarrantRequest.signDate(this.services.now());
    this.date.reset(today);
    this.signDate.reset(today);
  }
}
