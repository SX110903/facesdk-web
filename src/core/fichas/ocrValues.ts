import { TextKey } from '../ocr/textKey';
import { Sex } from './ficha';

const codePattern = /^[A-Z0-9]{4}$/;

const knownEthnicities = [
  'Afroamericana', 'Afroamericano', 'Asiática', 'Asiático', 'Caucásica', 'Caucásico',
  'Hispana', 'Hispano', 'Latina', 'Latino', 'Árabe', 'Indígena', 'Mestiza', 'Mestizo',
];

// Letras que el OCR confunde con dígitos cuando el valor es un número.
const digitLookalikes: Readonly<Record<string, string>> = {
  O: '0', o: '0', Q: '0', D: '0',
  l: '1', I: '1', i: '1', '|': '1', '!': '1',
  Z: '2', z: '2',
  S: '5', s: '5',
  G: '6',
  B: '8',
};

/** Convierte el texto de un valor de la ficha al dato que representa. */
export class OcrValues {
  /**
   * Lee el número que hay al final del texto. Delante puede haber basura, como el icono
   * de alerta que la ficha pone junto a los ByC y BOLO.
   */
  static number(text: string): number | null {
    const tokens = text.split(' ').filter((t) => t.length > 0);
    if (tokens.length === 0) {
      return null;
    }

    const token = tokens[tokens.length - 1]!.replace(/^[([]+/, '').replace(/[)\].,:;]+$/, '');
    const asDigits = [...token].map(asDigit);
    const digits = token.length <= 3 && asDigits.every((d) => d !== null) ? asDigits.join('') : trailingDigits(token);

    return digits.length > 0 && digits.length <= 3 ? Number.parseInt(digits, 10) : null;
  }

  /**
   * Código de personaje con almohadilla ("#PLMX"), o null si el texto no lo parece.
   * El OCR a veces lee la almohadilla como "H", "4" o "FH", o se la come.
   */
  static code(text: string): string | null {
    // Solo letras ASCII, como ToUpperInvariant en escritorio: toUpperCase convertiría «ß» en «SS»,
    // «ﬁ» en «FI» o «ı» en «I» y saldría un código que no está en la captura.
    let compact = text.replace(/\s/g, '').replace(/[a-z]/g, (c) => c.toUpperCase());

    if (compact.startsWith('#')) {
      compact = compact.substring(1);
    } else if ((compact.length === 5 || compact.length === 6) && [...compact.slice(0, -4)].every((c) => 'HF4*+'.includes(c))) {
      compact = compact.slice(-4);
    }

    return codePattern.test(compact) ? '#' + compact : null;
  }

  static sex(text: string): Sex {
    const key = TextKey.from(text);
    if (TextKey.resembles(key, 'masculino')) {
      return Sex.Male;
    }

    return TextKey.resembles(key, 'femenino') ? Sex.Female : Sex.Unknown;
  }

  /** Devuelve la raza bien escrita si es una conocida; si no, el texto tal cual. */
  static ethnicity(text: string): string {
    const key = TextKey.from(text);
    const known = knownEthnicities
      .map((spelling) => ({ spelling, key: TextKey.from(spelling) }))
      .filter((e) => TextKey.resembles(key, e.key))
      .sort((a, b) => TextKey.distance(key, a.key) - TextKey.distance(key, b.key));

    return known[0]?.spelling ?? text.trim();
  }

  /** Solo letras, espacios, guiones, apóstrofos y puntos, como un nombre de personaje. */
  static name(text: string): string {
    const kept = [...text].filter((c) => /\p{L}/u.test(c) || " -'.".includes(c)).join('');
    return kept.split(' ').filter((w) => w.length > 0).join(' ');
  }

  static looksLikeName(text: string): boolean {
    const chars = [...text];
    const letters = chars.filter((c) => /\p{L}/u.test(c)).length;
    const visible = chars.filter((c) => !/\s/.test(c)).length;
    return letters >= 3 && !chars.some((c) => /\p{Nd}/u.test(c)) && letters >= visible * 0.8;
  }
}

function asDigit(c: string): string | null {
  return /^[0-9]$/.test(c) ? c : (digitLookalikes[c] ?? null);
}

// "A1" o "arrestos6": solo cuentan los dígitos de verdad. La "s" final de "Adams" no es un cinco.
function trailingDigits(token: string): string {
  return /[0-9]*$/.exec(token)![0];
}
