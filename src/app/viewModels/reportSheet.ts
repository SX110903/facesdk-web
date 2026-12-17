import type { ReportField, ReportSheetData } from '../../documents/sheetData';
import type { ReportViewModel } from './reportViewModel';

const derivedFields = ['date', 'firstName', 'lastName', 'id', 'caption', 'observations'] as const;

/** Los textos del informe que salen de la ficha y se pueden cambiar a mano. */
export type DerivedField = (typeof derivedFields)[number];

/** Lo que pinta la hoja del informe, con los nombres de sheetData. */
export function reportSheetData(report: ReportViewModel): ReportSheetData {
  return {
    ticket: report.ticket,
    date: report.date.value,
    agent: report.agent,
    resolverDepartment: report.resolverDepartment,
    requester: report.requester,
    requesterDepartment: report.requesterDepartment,
    relatedInvestigation: report.relatedInvestigation,
    reason: report.reason,
    study: report.study,
    studyPlace: report.studyPlace,
    resources: report.resources,
    rolesLink: report.rolesLink,
    firstName: report.firstName.value,
    lastName: report.lastName.value,
    id: report.id.value,
    match: report.match,
    photo: report.photoUrl,
    caption: report.caption.value,
    observations: report.observations.value,
    additionalObservations: report.additionalObservations,
    needsAgent: report.needsAgent,
  };
}

/** Un texto cambiado en la hoja: va al texto que sigue a la ficha o a la propiedad del mismo nombre. */
export function editReport(report: ReportViewModel, field: ReportField, value: string): void {
  if (isDerived(field)) {
    report[field].value = value;
  } else {
    report[field] = value;
  }
}

function isDerived(field: ReportField): field is DerivedField {
  return (derivedFields as readonly string[]).includes(field);
}
