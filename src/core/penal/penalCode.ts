import { TextKey } from '../ocr/textKey';
import table from './codigo-penal.tsv?raw';
import { PenalArticle, Severity } from './penalArticle';
import { usageNotes } from './penalNotes';

const articleWords = ['artículo', 'articulo', 'art.', 'art'];

const severities = new Map<string, Severity>([
  ['LEVE', Severity.Minor],
  ['MODERADO', Severity.Moderate],
  ['GRAVE', Severity.Serious],
  ['FEDERAL', Severity.Federal],
]);

interface Entry {
  readonly article: PenalArticle;
  /** El nombre sin tildes ni mayúsculas, que es contra lo que se busca. */
  readonly key: string;
  readonly words: readonly string[];
}

/** El Código Penal de San Andreas que va dentro de Tai, para elegir los delitos de una solicitud. */
export class PenalCode {
  /** El día en que se copió de la hoja pública del servidor. El código cambia sin aviso. */
  static readonly consultedOn = '16/11/2026';

  static get articles(): readonly PenalArticle[] {
    return entries().map((entry) => entry.article);
  }

  static find(number: string): PenalArticle | null {
    const wanted = number.trim();
    return entries().find((entry) => entry.article.number === wanted)?.article ?? null;
  }

  /**
   * Los artículos que casan con lo escrito, por número («8.7», «art. 8») o por nombre sin
   * importar tildes ni mayúsculas, los más parecidos primero.
   */
  static search(text: string, limit: number): readonly PenalArticle[] {
    if (limit <= 0 || text.trim().length === 0) {
      return [];
    }

    const number = numberIn(text);
    const found = number !== null ? byNumber(number) : byName(TextKey.from(text));
    return found.slice(0, limit).map((entry) => entry.article);
  }

  /**
   * Varios números de artículo escritos de una vez, como «8.7, 8.21» o «art. 8,7 y 8,14», en
   * orden y sin repetir. Null si lo escrito no son dos o más números de artículo.
   */
  static listIn(text: string): readonly string[] | null {
    const words = text
      .toLowerCase()
      // «8,7» es el 8.7: la coma que separa dos artículos va seguida de un espacio.
      .replace(/(\p{Nd}),(?=\p{Nd})/gu, '$1.')
      .split(/[\s,;]+/u)
      .filter((word) => word.length > 0 && word !== 'y' && !articleWords.includes(word));
    const numbers = [...new Set(words)];
    return numbers.length > 1 && numbers.every((word) => /^\p{Nd}+(?:\.\p{Nd}+)+$/u.test(word)) ? numbers : null;
  }
}

// La tabla se lee la primera vez que se busca un delito, no al abrir Tai.
let loaded: readonly Entry[] | null = null;

function entries(): readonly Entry[] {
  return (loaded ??= load());
}

function byNumber(number: string): Entry[] {
  const prefix = number.includes('.') ? number : number + '.';
  const order = (entry: Entry) => (entry.article.number === number ? 0 : 1);
  return entries()
    .filter((entry) => entry.article.number === number || entry.article.number.startsWith(prefix))
    .sort((a, b) => order(a) - order(b));
}

function byName(key: string): readonly Entry[] {
  if (key.length === 0) {
    return [];
  }

  const words = key.split(' ');
  const matches = entries()
    .flatMap((entry) => {
      const rank = rankOf(entry, key, words);
      return rank === null ? [] : [{ entry, rank }];
    })
    .sort((a, b) => a.rank - b.rank)
    .map((match) => match.entry);

  // Si no sale nada, se admite una letra bailada: «sequestro» encuentra «secuestro».
  return matches.length > 0 || words.length > 1
    ? matches
    : entries().filter((entry) => entry.words.some((word) => TextKey.resembles(key, word)));
}

// Cuanto más al principio del nombre cae lo escrito, antes sale. Null si no casa.
function rankOf(entry: Entry, key: string, words: readonly string[]): number | null {
  if (entry.key.startsWith(key)) {
    return 0;
  }

  if (words.every((word) => entry.words.some((own) => own.startsWith(word)))) {
    return 1;
  }

  return words.every((word) => entry.key.includes(word)) ? 2 : null;
}

// «8.7», «8,7», «art. 8.7» o «artículo 8» son un número de artículo; cualquier otra cosa, un nombre.
function numberIn(text: string): string | null {
  let rest = text.trim().toLowerCase().replaceAll(',', '.');
  const word = articleWords.find((w) => rest.startsWith(w));
  if (word !== undefined) {
    rest = rest.slice(word.length).trimStart();
  }

  return /^\p{Nd}[\p{Nd}.]*$/u.test(rest) ? rest : null;
}

function load(): Entry[] {
  return table
    .split(/\r\n|\r|\n/)
    .filter((line) => line.length > 0 && line[0] !== '#')
    .map((line) => {
      const article = parse(line);
      const key = TextKey.from(article.name);
      return { article, key, words: key.split(' ') };
    });
}

function parse(line: string): PenalArticle {
  const columns = line.split('\t');
  if (columns.length !== 5 && columns.length !== 6) {
    throw new Error('Línea del Código Penal mal formada: ' + line);
  }

  const [number, name, fine, jail, gravity, description = ''] = columns;
  const severity = severities.get(gravity);
  if (severity === undefined) {
    throw new Error('Gravedad desconocida en el Código Penal: ' + line);
  }

  return new PenalArticle(number, name, fine, jail, severity, unescape(description), usageNotes.get(number));
}

// En la tabla, cada artículo ocupa una línea: los saltos de la descripción van como «\n».
function unescape(text: string): string {
  return text.replace(/\\(n|\\)/g, (_, code: string) => (code === 'n' ? '\n' : '\\'));
}
