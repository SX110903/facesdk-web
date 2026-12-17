import type { MissingDataViewModel } from '../viewModels/missingDataViewModel';
import type { Confirmation } from './confirmation';

/** Un archivo que sale de Tai, con el nombre que se propone. */
export interface SavedFile {
  readonly name: string;
}

/** Dónde ha elegido el usuario guardar, antes de dibujar nada: un sitio por archivo, en el mismo orden. */
export interface SaveTarget {
  /** La carpeta elegida para varios archivos, para contarlo. Null si no se ha elegido ninguna. */
  readonly folder: string | null;
  readonly files: readonly FileTarget[];
}

/** El sitio de un archivo: el nombre con el que queda y cómo escribirlo allí. */
export interface FileTarget {
  /** El que se ha escrito en el selector de un archivo suelto; si no, el propuesto. */
  readonly name: string;
  /** Si el navegador lo ha vaciado al elegirlo, como hace Chrome con el selector de un archivo suelto. */
  readonly emptied?: boolean;
  write(blob: Blob): Promise<void>;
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
   * Pregunta dónde guardar los archivos antes de hacerlos, porque el navegador solo abre el
   * selector nada más hacer clic: un archivo, donde elija el usuario; varios, en la carpeta que
   * elija. Donde no deja elegir, se descargan. Null si cierra el selector.
   */
  saveFiles(files: readonly SavedFile[]): Promise<SaveTarget | null>;
}
