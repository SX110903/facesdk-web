import type { MissingDataViewModel } from '../viewModels/missingDataViewModel';
import type { Confirmation } from './confirmation';

/** Un archivo que sale de Tai, con el nombre que se propone. */
export interface SavedFile {
  readonly name: string;
  readonly blob: Blob;
}

/**
 * Lo que los modelos necesitan preguntarle a quien usa Tai. La página lo cumple con sus
 * diálogos y las pruebas con respuestas preparadas.
 */
export interface Dialogs {
  /** Pide de una vez los datos que faltan. False si el usuario lo deja para luego. */
  askMissingData(data: MissingDataViewModel): Promise<boolean>;

  /** Una pregunta antes de algo que conviene pensar dos veces. True si se sigue adelante. */
  confirm(confirmation: Confirmation): Promise<boolean>;

  /**
   * Guarda los archivos de una vez donde elija el usuario: una carpeta si el navegador deja
   * elegirla, y si no, descargas. False si cierra el selector sin guardar nada.
   */
  saveFiles(files: readonly SavedFile[]): Promise<boolean>;
}
