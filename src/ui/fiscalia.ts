/** La web de la fiscalía, que rellena su plantilla TI facial con lo que lleva el enlace. */
export const fiscaliaWeb = 'https://fiscalia-documento.vercel.app/';

// La web corta cada dato a este largo; se corta antes para que el enlace no crezca de más.
const maxLength = 1000;

type Text = { readonly value: string };

/** Lo que el enlace necesita del Informe TI. ReportViewModel lo cumple tal cual. */
export interface ReportFields {
  readonly ticket: string;
  readonly agent: string;
  readonly requester: string;
  readonly rolesLink: string;
  readonly match: string;
  readonly additionalObservations: string;
  readonly firstName: Text;
  readonly lastName: Text;
  readonly id: Text;
  readonly caption: Text;
  readonly observations: Text;
}

/** Los datos del informe con los nombres de TiFacialFormData, que son los que la web lee del enlace. */
export function fiscaliaFields(report: ReportFields): Record<string, string> {
  const observations = [report.observations.value, report.additionalObservations]
    .map((text) => text.trim())
    .filter((text) => text.length > 0)
    .join('\n');
  const fields: Record<string, string> = {
    documento: 'ti-facial',
    ticket: report.ticket,
    agenteResolutor: report.agent,
    solicitante: report.requester,
    rolesLink: webLink(report.rolesLink),
    sujetoNombre: report.firstName.value,
    sujetoApellido: report.lastName.value,
    sujetoId: report.id.value,
    coincidencia: percentage(report.match),
    fotoCaption: report.caption.value,
    observaciones: observations,
  };

  for (const [key, value] of Object.entries(fields)) {
    fields[key] = value.trim().slice(0, maxLength);
  }

  return fields;
}

/**
 * «Abrir en Fiscalía»: la web con el informe en el fragmento (#tai=), en JSON UTF-8 y base64url
 * sin relleno. El fragmento no llega al servidor: los datos solo los lee la página.
 */
export function fiscaliaLink(report: ReportFields): string {
  const bytes = new TextEncoder().encode(JSON.stringify(fiscaliaFields(report)));
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }

  return fiscaliaWeb + '#tai=' + btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

// La web lo pide como número de 0 a 100: «85», «85%» o «85 %» valen; lo demás no se manda.
function percentage(text: string): string {
  const digits = text.trim().replace(/\s*%$/, '');
  return /^\d+$/.test(digits) && Number(digits) <= 100 ? String(Number(digits)) : '';
}

// La web lo pide como dirección: solo pasa un enlace http o https entero.
function webLink(text: string): string {
  try {
    const url = new URL(text.trim());
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : '';
  } catch {
    return '';
  }
}
