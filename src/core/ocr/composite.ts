import type { Box } from './ocrPage';

/**
 * Un trozo de la captura (source) y dónde va en la imagen compuesta (target). Con fitToInk
 * solo se copia el último grupo de trazos del trozo (el número, sin el icono ni el hueco que
 * lo separa de su etiqueta) y se pega contra el borde izquierdo de target.
 */
export class CompositePiece {
  constructor(
    readonly source: Box,
    readonly target: Box,
    readonly fitToInk = false,
  ) {}
}

/**
 * Una imagen nueva hecha con trozos de la captura. Sirve para volver a leer cosas que el OCR
 * pierde sueltas, como un "0" solo al final de una fila: pegado a su etiqueta se lee bien.
 */
export class Composite {
  readonly pieces: readonly CompositePiece[];

  constructor(
    pieces: readonly CompositePiece[],
    readonly width: number,
    readonly height: number,
  ) {
    this.pieces = [...pieces];
  }
}
