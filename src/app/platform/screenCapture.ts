/** «Capturar el juego»: lo que en escritorio era el recorte de Windows. */
export interface ScreenCapture {
  /**
   * Una imagen de la ventana que elija el usuario. Null si cierra el selector sin elegir. Cuando
   * se sabe por qué no hay imagen, falla con uno de los nombres de abajo.
   */
  grab(): Promise<Blob | null>;
}

/** Ha elegido la pantalla entera y solo tiene una: lo que se ve en ella es Tai, no el juego. */
export const wholeScreen = 'WholeScreenCapture';

/** La ventana elegida no manda imagen: el juego está minimizado o a pantalla completa. */
export const noFrame = 'NoFrameCapture';
