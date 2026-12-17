import { WarrantRequest } from '../../core/informes/warrantRequest';
import type { WarrantCommand, WarrantField, WarrantSheetData } from '../../documents/sheetData';
import { ChargeViewModel } from './chargeViewModel';
import type { WarrantRequestViewModel } from './warrantRequestViewModel';

const derivedFields = ['date', 'signDate', 'fullName', 'identification', 'lastAddress'] as const;
const checkboxes = ['detention', 'homeSearch', 'alerts'] as const;

type DerivedField = (typeof derivedFields)[number];
type Checkbox = (typeof checkboxes)[number];
type TextField = Exclude<WarrantField, DerivedField | Checkbox | `${string}.${string}`>;

/** Lo que pinta la hoja de la solicitud, con los nombres de sheetData. */
export function warrantSheetData(warrant: WarrantRequestViewModel): WarrantSheetData {
  return {
    legalBasis: warrant.legalBasis,
    caseNumber: warrant.caseNumber,
    date: warrant.date.value,
    prosecutor: warrant.prosecutor,
    court: warrant.court,
    fullName: warrant.fullName.value,
    alias: warrant.alias,
    identification: warrant.identification.value,
    birthDate: warrant.birthDate,
    nationality: warrant.nationality,
    lastAddress: warrant.lastAddress.value,
    facts: warrant.facts,
    charges: warrant.charges.chosen.map(({ number, article, name, severity }) => ({ number, article, name, severity })),
    severities: ChargeViewModel.severities,
    detention: warrant.detention,
    homeSearch: warrant.homeSearch,
    alerts: warrant.alerts,
    evidenceKinds: warrant.evidenceKinds.map(({ name, isChecked }) => ({ name, isChecked })),
    evidence: warrant.evidence.map((item) => ({
      kind: item.kind,
      heading: item.heading,
      link: item.link,
      description: item.description.value,
      canRemove: item.canRemove,
    })),
    evidenceKindNames: WarrantRequest.evidenceKinds,
    signPlace: warrant.signPlace,
    signDate: warrant.signDate.value,
    needsProsecutor: warrant.needsProsecutor,
  };
}

/** Un dato cambiado en la hoja. Las casillas llegan como «true» o «false». */
export function editWarrant(warrant: WarrantRequestViewModel, field: WarrantField, value: string): void {
  const [list, position, property] = field.split('.');
  const index = Number(position);
  if (list === 'charges') {
    const charge = warrant.charges.chosen[index];
    if (charge !== undefined) {
      charge[property as 'article' | 'name' | 'severity'] = value;
    }
  } else if (list === 'evidenceKinds') {
    const option = warrant.evidenceKinds[index];
    if (option !== undefined) {
      option.isChecked = value === 'true';
    }
  } else if (list === 'evidence') {
    const item = warrant.evidence[index];
    if (item !== undefined && property === 'description') {
      item.description.value = value;
    } else if (item !== undefined) {
      item[property as 'kind' | 'link'] = value;
    }
  } else if (isOneOf(field, derivedFields)) {
    warrant[field].value = value;
  } else if (isOneOf(field, checkboxes)) {
    warrant[field] = value === 'true';
  } else {
    warrant[field as TextField] = value;
  }
}

/** Los botones de la hoja, con la posición del delito o la prueba a la que van. */
export function commandWarrant(warrant: WarrantRequestViewModel, command: WarrantCommand, index = -1): void {
  if (command === 'addEvidence') {
    void warrant.addEvidenceCommand.execute();
    return;
  }

  if (command === 'charges.remove') {
    const charge = warrant.charges.chosen[index];
    if (charge !== undefined) {
      warrant.charges.remove(charge);
    }

    return;
  }

  const item = warrant.evidence[index];
  if (item !== undefined) {
    void warrant.removeEvidenceCommand.execute(item);
  }
}

function isOneOf<T extends string>(field: string, names: readonly T[]): field is T {
  return (names as readonly string[]).includes(field);
}
