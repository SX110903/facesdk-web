/**
 * Forma comparable de un texto leído por OCR: minúsculas, sin tildes y solo letras y
 * dígitos separados por un espacio. "Nº de arrestos" y "N° de Arrestos" quedan casi iguales.
 */
export class TextKey {
  static from(text: string): string {
    let key = '';
    let pendingSpace = false;

    for (const c of text.normalize('NFKD')) {
      if (/\p{Mn}/u.test(c)) {
        continue;
      }

      if (!/[\p{L}\p{Nd}]/u.test(c)) {
        pendingSpace = true;
        continue;
      }

      if (pendingSpace && key.length > 0) {
        key += ' ';
      }

      pendingSpace = false;
      key += c.toLowerCase();
    }

    return key;
  }

  /** Compara dos claves admitiendo algunos errores típicos del OCR. */
  static resembles(key: string, expected: string): boolean {
    if (key.length === 0) {
      return false;
    }

    const n = expected.length;
    const tolerance = n <= 3 ? 0 : n <= 6 ? 1 : n <= 10 ? 2 : 3;

    return Math.abs(key.length - n) <= tolerance && TextKey.distance(key, expected) <= tolerance;
  }

  /** Distancia de Levenshtein. */
  static distance(a: string, b: string): number {
    let previous = Array.from({ length: b.length + 1 }, (_, j) => j);
    let current = new Array<number>(b.length + 1).fill(0);

    for (let i = 1; i <= a.length; i++) {
      current[0] = i;
      for (let j = 1; j <= b.length; j++) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        current[j] = Math.min(current[j - 1]! + 1, previous[j]! + 1, previous[j - 1]! + cost);
      }

      [previous, current] = [current, previous];
    }

    return previous[b.length]!;
  }
}
