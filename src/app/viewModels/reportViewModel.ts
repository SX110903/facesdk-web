import type { Ficha } from '../../core/fichas/ficha';
import { TiReport } from '../../core/informes/tiReport';
import type { Box } from '../../core/ocr/ocrPage';
import type { RgbaImage } from '../../core/ocr/rgbaImage';
import { ChatText } from '../../core/roles/chatText';
import { FacePhoto } from '../../documents/facePhoto';
import type { ReportField, ReportSheetData } from '../../documents/sheetData';
import { CaptureSource, InvalidCaptureException } from '../../ocr/captureSource';
import { DerivedText } from './derivedText';
import { type DocumentServices, ExportableDocument, type Wording } from './exportableDocument';
import { ReportPhoto } from './reportPhoto';
import { type DerivedField, editReport, reportSheetData } from './reportSheet';
import { StatusKind } from './statusKind';

const phrases: Wording = {
  hint: 'Haz clic en cualquier texto del informe para cambiarlo.',
  copied: 'Informe copiado como imagen. Pégalo con Ctrl+V donde lo entregues.',
  copiedIncomplete: 'Informe copiado, pero le falta {0}. Pégalo con Ctrl+V.',
  downloaded: 'El navegador no ha dejado copiar el informe: lo he descargado en PNG.',
  pending: 'El informe se generará cuando tenga todos los datos.',
  saveTitle: 'Guardar el informe',
};

/** Lo que el informe necesita además de lo de cualquier documento. */
export interface ReportServices extends DocumentServices {
  /** Los píxeles de una imagen, para la foto que se pega o se arrastra al informe. */
  readonly decode: (image: Blob) => Promise<RgbaImage>;
  /** La foto como data URL para la hoja. En la página sale de un canvas. */
  readonly photoUrl: (photo: RgbaImage) => string;
}

type CaseField = Exclude<ReportField, DerivedField | 'agent' | 'requester' | 'requesterDepartment'>;

/**
 * El Informe Técnico TI, con la plantilla de fiscalia-documento. Lo que dice la ficha se rellena
 * solo, quién firma y quién lo pide se recuerdan de una vez para otra, y por cada caso basta con
 * el ticket y el porcentaje. Todo lo demás lleva el valor de la web y se puede cambiar. Antes de
 * generarlo se pide lo que falte, para que nunca salga con huecos.
 */
export class ReportViewModel extends ExportableDocument {
  readonly date = new DerivedText();
  readonly firstName = new DerivedText();
  readonly lastName = new DerivedText();
  readonly id = new DerivedText();
  readonly caption = new DerivedText();
  readonly observations = new DerivedText();

  private readonly caseData: Record<CaseField, string> = {
    ticket: '',
    match: '',
    rolesLink: '',
    additionalObservations: '',
    resolverDepartment: TiReport.resolverDepartment,
    relatedInvestigation: TiReport.relatedInvestigation,
    reason: TiReport.reason,
    study: TiReport.study,
    studyPlace: TiReport.studyPlace,
    resources: TiReport.resources,
  };

  private readonly photos: ReportPhoto;
  private hasCapture = false;
  private newCapture = true;
  private investigationWritten = false;

  constructor(private readonly reportServices: ReportServices) {
    super(reportServices, phrases);
    this.photos = new ReportPhoto(reportServices.photoUrl);
    this.photos.subscribe(() => {
      this.notify('photo');
      this.notify('hasPhoto');
    });
    this.date.reset(TiReport.date(reportServices.now()));
    for (const name of ['date', 'firstName', 'lastName', 'id', 'caption', 'observations'] as const) {
      this[name].edited.add(() => this.markEdited());
      this.relay(this[name], name);
    }
  }

  get title(): string {
    return 'Informe Técnico TI';
  }

  get agent(): string {
    return this.settings.agent;
  }

  set agent(value: string) {
    this.remember(this.settings.with({ agent: value ?? '' }), 'agent', 'needsAgent');
  }

  get requester(): string {
    return this.settings.requester;
  }

  set requester(value: string) {
    this.remember(this.settings.with({ requester: value ?? '' }), 'requester', 'needsAgent');
  }

  get requesterDepartment(): string {
    return this.settings.requesterDepartment;
  }

  set requesterDepartment(value: string) {
    this.remember(this.settings.with({ requesterDepartment: value ?? '' }), 'requesterDepartment', 'needsAgent');
  }

  get needsAgent(): boolean {
    return this.agent.trim().length === 0;
  }

  get ticket(): string {
    return this.caseData.ticket;
  }

  set ticket(value: string) {
    this.setCaseData(this.caseData, 'ticket', value ?? '');
  }

  get match(): string {
    return this.caseData.match;
  }

  set match(value: string) {
    this.setCaseData(this.caseData, 'match', value ?? '');
  }

  get rolesLink(): string {
    return this.caseData.rolesLink;
  }

  set rolesLink(value: string) {
    this.setCaseData(this.caseData, 'rolesLink', value ?? '');
  }

  get additionalObservations(): string {
    return this.caseData.additionalObservations;
  }

  set additionalObservations(value: string) {
    this.setCaseData(this.caseData, 'additionalObservations', value ?? '');
  }

  get resolverDepartment(): string {
    return this.caseData.resolverDepartment;
  }

  set resolverDepartment(value: string) {
    this.setCaseData(this.caseData, 'resolverDepartment', value ?? '');
  }

  get relatedInvestigation(): string {
    return this.caseData.relatedInvestigation;
  }

  set relatedInvestigation(value: string) {
    if (this.setCaseData(this.caseData, 'relatedInvestigation', value ?? '')) {
      this.investigationWritten = true;
    }
  }

  get reason(): string {
    return this.caseData.reason;
  }

  set reason(value: string) {
    this.setCaseData(this.caseData, 'reason', value ?? '');
  }

  get study(): string {
    return this.caseData.study;
  }

  set study(value: string) {
    this.setCaseData(this.caseData, 'study', value ?? '');
  }

  get studyPlace(): string {
    return this.caseData.studyPlace;
  }

  set studyPlace(value: string) {
    this.setCaseData(this.caseData, 'studyPlace', value ?? '');
  }

  get resources(): string {
    return this.caseData.resources;
  }

  set resources(value: string) {
    this.setCaseData(this.caseData, 'resources', value ?? '');
  }

  /** La foto pegada a mano manda; si no, la de la ficha, salvo que la ficha no la cargue. */
  get photo(): RgbaImage | null {
    return this.photos.image;
  }

  get hasPhoto(): boolean {
    return this.photos.image !== null;
  }

  suggestedFileName(extension: string): string {
    return ExportableDocument.fileName(`Informe TI ${this.caption.value}`, extension);
  }

  /**
   * Una captura nueva: se recorta su foto y los datos de la ficha vuelven a mandar. Si ya había
   * otra, la coincidencia y el enlace de los roles eran de esa persona y se van con ella. ficha es
   * la imagen en la que se leyó, la de los recuadros de la lectura.
   */
  useCapture(ficha: RgbaImage, photo: Box | null): void {
    this.photos.useCapture(photo === null ? null : FacePhoto.crop(ficha, photo));
    if (this.hasCapture) {
      this.change(this.caseData, 'match', '');
      this.change(this.caseData, 'rolesLink', '');
      this.change(this.caseData, 'additionalObservations', '');
    }

    this.hasCapture = true;
    this.newCapture = true;
    this.date.reset(TiReport.date(this.services.now()));
  }

  /**
   * La investigación relacionada es la causa de la busca y captura que acompaña al informe
   * mientras no se escriba otra cosa a mano. Sin causa vuelve a su valor de partida.
   */
  useCase(caseNumber: string): void {
    if (!this.investigationWritten) {
      const clean = ChatText.clean(caseNumber);
      this.change(this.caseData, 'relatedInvestigation', clean.length > 0 ? clean : TiReport.relatedInvestigation);
    }
  }

  useFicha(ficha: Ficha): void {
    const apply = this.newCapture
      ? (text: DerivedText, value: string) => text.reset(value)
      : (text: DerivedText, value: string) => text.follow(value);
    this.newCapture = false;

    apply(this.firstName, TiReport.firstName(ficha));
    apply(this.lastName, TiReport.lastName(ficha));
    apply(this.id, ficha.code);
    apply(this.caption, TiReport.caption(ficha));
    apply(this.observations, TiReport.observations(ficha));

    this.photos.showCaptured(ficha.photoLoaded);
  }

  /** Otra foto en lugar de la recortada de la ficha: pegada o arrastrada al informe. */
  async usePhotoAsync(load: () => Promise<Blob | null>): Promise<void> {
    try {
      const image = await load();
      if (image === null) {
        return;
      }

      this.photos.paste(await this.reportServices.decode(image));
      this.markEdited();
      this.tell('Foto cambiada.', StatusKind.Success);
    } catch (error) {
      // Lo que no se puede ni descodificar se cuenta como foto, igual que en escritorio.
      const told = error instanceof InvalidCaptureException && error.message !== CaptureSource.unreadable;
      this.tell(told ? error.message : 'Esa imagen no se puede usar como foto. Prueba con un PNG o un JPG.', StatusKind.Error);
    }
  }

  /** La foto como data URL para la hoja. */
  get photoUrl(): string | null {
    return this.photos.url;
  }

  /** Lo que pinta la hoja del informe. */
  toSheetData(): ReportSheetData {
    return reportSheetData(this);
  }

  /** Un texto cambiado en la hoja, por el nombre de su dato. */
  edit(field: ReportField, value: string): void {
    editReport(this, field, value);
  }

  // La hora del informe es la de generarlo, salvo que el usuario la haya escrito a mano.
  protected override refresh(): void {
    this.date.follow(TiReport.date(this.services.now()));
  }

  protected clearCase(): void {
    this.ticket = '';
    this.match = '';
    this.rolesLink = '';
    this.additionalObservations = '';
    this.resolverDepartment = TiReport.resolverDepartment;
    this.relatedInvestigation = TiReport.relatedInvestigation;
    this.investigationWritten = false;
    this.reason = TiReport.reason;
    this.study = TiReport.study;
    this.studyPlace = TiReport.studyPlace;
    this.resources = TiReport.resources;

    this.photos.clear();
    this.hasCapture = false;
    this.newCapture = true;
    for (const text of [this.firstName, this.lastName, this.id, this.caption, this.observations]) {
      text.reset('');
    }

    this.date.reset(TiReport.date(this.services.now()));
  }

  protected missing(): string {
    const missing: string[] = [];
    const addIfEmpty = (value: string, name: string) => {
      if (value.trim().length === 0) {
        missing.push(name);
      }
    };

    addIfEmpty(this.agent, 'el agente resolutor');
    addIfEmpty(this.ticket, 'el ticket');
    addIfEmpty(this.match, 'la coincidencia');
    addIfEmpty(this.id.value, 'el ID');
    return ExportableDocument.enumerate(missing);
  }
}
