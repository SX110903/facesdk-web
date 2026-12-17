/**
 * Lo que enlaza la hoja del Informe TI (ReportPage.axaml), con los nombres de ReportViewModel.
 * Los DerivedText van ya por su valor: date es Date.Value.
 */
export interface ReportSheetData {
  ticket: string;
  date: string;
  agent: string;
  resolverDepartment: string;
  requester: string;
  requesterDepartment: string;
  relatedInvestigation: string;
  reason: string;
  study: string;
  studyPlace: string;
  resources: string;
  rolesLink: string;
  firstName: string;
  lastName: string;
  id: string;
  match: string;
  /** La foto como data URL, o null si no hay: HasPhoto es photo !== null. */
  photo: string | null;
  caption: string;
  observations: string;
  additionalObservations: string;
  needsAgent: boolean;
}

/** Un texto del informe que se escribe en la hoja; es el nombre de su dato. */
export type ReportField = Exclude<keyof ReportSheetData, 'photo' | 'needsAgent'>;

/** Un delito de la tabla: ChargeViewModel. */
export interface ChargeSheetData {
  number: number;
  article: string;
  name: string;
  severity: string;
}

/** Una casilla de «Tipos de Pruebas a Presentar»: EvidenceKindOption. */
export interface EvidenceKindSheetData {
  name: string;
  isChecked: boolean;
}

/** Una prueba: EvidenceViewModel. description es Description.Value. */
export interface EvidenceSheetData {
  kind: string;
  heading: string;
  link: string;
  description: string;
  canRemove: boolean;
}

/** Lo que enlaza la hoja de la Solicitud (WarrantPage.axaml), con los nombres de WarrantRequestViewModel. */
export interface WarrantSheetData {
  legalBasis: string;
  caseNumber: string;
  date: string;
  prosecutor: string;
  court: string;
  fullName: string;
  alias: string;
  identification: string;
  birthDate: string;
  nationality: string;
  lastAddress: string;
  facts: string;
  /** Charges.Chosen. */
  charges: readonly ChargeSheetData[];
  /** ChargeViewModel.Severities, la lista de la gravedad. */
  severities: readonly string[];
  detention: boolean;
  homeSearch: boolean;
  alerts: boolean;
  evidenceKinds: readonly EvidenceKindSheetData[];
  evidence: readonly EvidenceSheetData[];
  /** WarrantRequestViewModel.EvidenceKindNames, la lista del tipo de prueba. */
  evidenceKindNames: readonly string[];
  signPlace: string;
  signDate: string;
  needsProsecutor: boolean;
}

/**
 * Lo que se cambia en la hoja de la solicitud: un dato por su nombre o, en las listas, por su
 * posición («charges.0.severity»). Las casillas mandan «true» o «false».
 */
export type WarrantField =
  | Exclude<
      keyof WarrantSheetData,
      'charges' | 'severities' | 'evidenceKinds' | 'evidence' | 'evidenceKindNames' | 'needsProsecutor'
    >
  | `charges.${number}.${'article' | 'name' | 'severity'}`
  | `evidenceKinds.${number}.isChecked`
  | `evidence.${number}.${'kind' | 'link' | 'description'}`;

/** Los botones de la hoja en pantalla: Charges.RemoveCommand, RemoveEvidenceCommand y AddEvidenceCommand. */
export type WarrantCommand = 'charges.remove' | 'removeEvidence' | 'addEvidence';
