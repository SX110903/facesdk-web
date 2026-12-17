import { copyImage } from '../../documents/clipboardImage';

/**
 * Lo que los modelos necesitan del portapapeles. La página lo cumple con el del navegador y las
 * pruebas con uno en memoria.
 */
export interface ClipboardAccess {
  writeText(text: string): Promise<void>;

  /**
   * Copia la imagen para pegarla con Ctrl+V o, si el navegador no deja, la descarga con ese
   * nombre. Puede llegar aún por dibujar: Safari solo copia si se le pide en el mismo clic.
   */
  writeImage(png: Blob | Promise<Blob>, fileName: string): Promise<'copied' | 'downloaded'>;
}

/** El portapapeles del navegador. Sin permiso o sin foco, writeText falla y el modelo lo cuenta. */
export const browserClipboard: ClipboardAccess = {
  writeText: (text) => navigator.clipboard.writeText(text),
  writeImage: (png, fileName) => copyImage(png, fileName),
};
