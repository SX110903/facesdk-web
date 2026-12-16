/** Una imagen ya decodificada: RGBA, cuatro bytes por píxel, fila tras fila. */
export class RgbaImage {
  constructor(
    readonly width: number,
    readonly height: number,
    readonly data: Uint8ClampedArray,
  ) {
    if (data.length !== width * height * 4) {
      throw new RangeError(`Se esperaban ${width * height * 4} bytes y hay ${data.length}.`);
    }
  }
}
