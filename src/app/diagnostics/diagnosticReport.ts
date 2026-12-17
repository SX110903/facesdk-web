import type { ReadingEngine } from '../platform/readingEngine';

const version = '0.1.0';

/**
 * Lo que copia «Informar de un problema»: el entorno y el estado del OCR, para pegarlo en el
 * issue. Nada de la ficha ni de la captura.
 */
export class DiagnosticReport {
  /** La de package.json; una prueba avisa si dejan de coincidir. */
  static readonly version = version;

  /** El formulario de error del repositorio, con el título y la versión ya puestos. */
  static readonly issueUrl =
    'https://github.com/SX110903/facesdk-web/issues/new?template=error.yml&title=' +
    encodeURIComponent(`Problema con Tai web ${version}`) +
    '&version=' +
    version;

  /**
   * El último estado puede nombrar a la persona, como el nombre del PDF guardado: lo que la
   * nombra se quita antes de copiarlo.
   */
  static summary(engine: Pick<ReadingEngine, 'status'>, lastStatus: string, person: readonly string[] = []): string {
    return [
      `Tai web ${version}`,
      'Navegador: ' + (globalThis.navigator?.userAgent ?? 'desconocido'),
      // Sin aislamiento entre orígenes el OCR lee con un solo hilo y tarda más.
      'Aislamiento entre orígenes: ' + (globalThis.crossOriginIsolated === true ? 'sí' : 'no'),
      'Motor de lectura: ' + engine.status(),
      'Último estado: ' + withoutPerson(lastStatus, person),
      '',
    ].join('\n');
  }
}

function withoutPerson(text: string, person: readonly string[]): string {
  return person
    .map((value) => value.trim())
    .filter((value) => value.length >= 3)
    .sort((a, b) => b.length - a.length)
    .reduce((rest, value) => rest.split(value).join('…'), text);
}
