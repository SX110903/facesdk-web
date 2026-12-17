/** Un tramo de filas o columnas, con sus dos extremos incluidos. */
export interface InkGroup {
  readonly start: number;
  readonly end: number;
}

/** Grupos de filas o columnas con trazo en un recorte de imagen. */
export class InkColumns {
  /**
   * El grupo que contiene center, saltando huecos de hasta maxGap. Sirve para quedarse con la
   * foto y no con la franja de arriba, separada de ella por más fondo. Null si el centro no
   * tiene trazo.
   */
  static groupAround(hasInk: readonly boolean[], center: number, maxGap: number): InkGroup | null {
    if (center < 0 || center >= hasInk.length || !hasInk[center]) {
      return null;
    }

    return { start: extend(hasInk, center, -1, maxGap), end: extend(hasInk, center, 1, maxGap) };
  }

  /**
   * El grupo de columnas con trazo más a la derecha. Dos columnas pertenecen al mismo grupo si
   * las separan como mucho maxGap columnas vacías, como las cifras de un número. Null si no hay
   * trazo.
   */
  static lastGroup(hasInk: readonly boolean[], maxGap: number): InkGroup | null {
    let end = hasInk.length - 1;
    while (end >= 0 && !hasInk[end]) {
      end--;
    }

    if (end < 0) {
      return null;
    }

    let start = end;
    let gap = 0;
    for (let column = end - 1; column >= 0 && gap <= maxGap; column--) {
      if (hasInk[column]) {
        start = column;
        gap = 0;
      } else {
        gap++;
      }
    }

    return { start, end };
  }
}

function extend(hasInk: readonly boolean[], from: number, step: number, maxGap: number): number {
  let last = from;
  let gap = 0;
  for (let i = from + step; i >= 0 && i < hasInk.length && gap <= maxGap; i += step) {
    if (hasInk[i]) {
      last = i;
      gap = 0;
    } else {
      gap++;
    }
  }

  return last;
}
