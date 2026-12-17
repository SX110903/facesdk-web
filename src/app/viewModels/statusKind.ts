/** El tono de un mensaje de la barra de estado. */
export const StatusKind = {
  Info: 'info',
  Success: 'success',
  Warning: 'warning',
  Error: 'error',
} as const;

export type StatusKind = (typeof StatusKind)[keyof typeof StatusKind];

/** Cómo los documentos cuentan algo en la barra de estado. */
export type ShowStatus = (message: string, kind: StatusKind) => void;
