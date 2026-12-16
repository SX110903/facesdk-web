/** Rectángulo en píxeles de la imagen original, origen arriba a la izquierda. */
export class Box {
  constructor(
    readonly x: number,
    readonly y: number,
    readonly width: number,
    readonly height: number,
  ) {}

  get right(): number {
    return this.x + this.width;
  }

  get bottom(): number {
    return this.y + this.height;
  }

  get centerX(): number {
    return this.x + this.width / 2;
  }

  get centerY(): number {
    return this.y + this.height / 2;
  }

  union(other: Box): Box {
    const x = Math.min(this.x, other.x);
    const y = Math.min(this.y, other.y);
    return new Box(x, y, Math.max(this.right, other.right) - x, Math.max(this.bottom, other.bottom) - y);
  }
}

/** Una palabra leída. La confianza va de 0 a 100 y solo la dan algunos motores. */
export class OcrWord {
  constructor(
    readonly text: string,
    readonly bounds: Box,
    readonly confidence?: number,
  ) {}
}

/** Lo que devuelve un motor de OCR, reducido a palabras con su posición. */
export class OcrPage {
  static readonly empty = new OcrPage([], 0, 0);

  readonly words: readonly OcrWord[];

  constructor(
    words: readonly OcrWord[],
    readonly width: number,
    readonly height: number,
  ) {
    this.words = words.filter((w) => w.text.trim().length > 0);
  }
}
