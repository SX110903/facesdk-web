/** «Capturar la pantalla»: lo que en escritorio era el recorte de Windows. */
export interface ScreenCapture {
  /** Una imagen de la pantalla, ventana o pestaña que elija el usuario. Null si cierra el selector sin elegir. */
  grab(): Promise<Blob | null>;
}
