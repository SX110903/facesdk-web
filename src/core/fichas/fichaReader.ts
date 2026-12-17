import { Box, type OcrPage, type OcrWord } from '../ocr/ocrPage';
import { type Phrase, PhraseGrouper } from '../ocr/phrase';
import { TextKey } from '../ocr/textKey';
import { Ficha, FichaField, FichaFields, Sex } from './ficha';
import { codeHasDigits, codesDiffer, cutValue, FichaReading, ReadingNote, unsureReading } from './fichaReading';
import { OcrValues } from './ocrValues';
import { RetryRow } from './rowStitcher';

type Labels = ReadonlyMap<FichaField, Phrase>;
type Sources = Map<FichaField, Box>;

const labelSpecs: readonly { field: FichaField; keyWords: readonly string[] }[] = [
  { field: FichaField.Code, keyWords: ['identificacion'] },
  { field: FichaField.Sex, keyWords: ['genero'] },
  { field: FichaField.Residence, keyWords: ['residencia'] },
  { field: FichaField.Age, keyWords: ['edad'] },
  { field: FichaField.Ethnicity, keyWords: ['raza'] },
  { field: FichaField.ActiveByC, keyWords: ['byc', 'activos'] },
  { field: FichaField.Bolos, keyWords: ['bolo', 'relacionados'] },
  { field: FichaField.Arrests, keyWords: ['arrestos'] },
];

export const numericFields = [FichaField.Age, FichaField.ActiveByC, FichaField.Bolos, FichaField.Arrests] as const;

// Confianza mínima (de 0 a 100) de las palabras de un valor para no marcarlo. Medida con el
// corpus: por debajo caen casi todos los nombres y números que salían mal sin aviso y casi
// ningún acierto. En el código no separa unos de otros, así que no se mira.
const unsureBelow: ReadonlyMap<FichaField, number> = new Map([
  [FichaField.Name, 50],
  [FichaField.Ethnicity, 50],
  [FichaField.Residence, 50],
  ...numericFields.map((field) => [field, 70] as const),
]);

const headings = ['mobile data computer', 'ficha gubernamental', 'informacion personal', 'editar ficha'];

// Los títulos que solo tiene la Ficha Gubernamental.
const fichaHeadings = ['ficha gubernamental', 'informacion personal'];

// Ancho mínimo de cada cifra, en alturas de su recuadro. En el corpus, el más estrecho de los
// números bien leídos es el 11, de media altura por cifra; el icono de alerta leído como un 4
// («44» por un 4) se queda en 0,4.
const minDigitWidth = 0.45;

// Cuánto puede separarse una etiqueta de la columna, en alturas de letra. Da margen por
// si el OCR pierde la primera palabra ("ByC", "Nº").
const maxLabelDrift = 4;

// Filas de la tabla, con etiqueta y valor, que hacen falta para dar la captura por una ficha.
const minTableRows = 2;

// En la captura medida, de lo alto del nombre a lo alto del código de debajo hay 25 px; la foto
// mide 230 de lado y acaba 17 px por encima del nombre.
const photoSidePerPitch = 230 / 25;
const photoGapPerPitch = 17 / 25;

/**
 * Saca los datos de la Ficha Gubernamental a partir del OCR de una captura.
 *
 * La ficha tiene dos columnas. A la izquierda, la foto con el nombre y el código debajo.
 * A la derecha, una tabla de etiqueta y valor. No se depende de cómo agrupe el motor las
 * líneas: se buscan las etiquetas y, para cada una, el texto que está en su mismo renglón
 * más a la derecha.
 */
export class FichaReader {
  static read(page: OcrPage): FichaReading {
    const phrases = PhraseGrouper.group(page);
    const labels = findLabels(phrases);
    const doubts: ReadingNote[] = [];
    const sources: Sources = new Map();

    const sex = readSex(labels, phrases, doubts, sources);
    const age = readAge(labels, phrases, doubts, sources);
    const ethnicity = readText(FichaField.Ethnicity, labels, phrases, sources);
    let ficha = new Ficha({
      sex,
      age,
      ethnicity: ethnicity === null ? '' : OcrValues.ethnicity(ethnicity),
      residence: readText(FichaField.Residence, labels, phrases, sources) ?? '',
      activeByC: readNumber(FichaField.ActiveByC, labels, phrases, sources),
      bolos: readNumber(FichaField.Bolos, labels, phrases, sources),
      arrests: readNumber(FichaField.Arrests, labels, phrases, sources),
      photoLoaded: !phrases.some(isNoPhotoText),
    });

    const leftColumn = leftColumnOf(page, phrases, labels);
    const caption = captionOf(leftColumn, labels);
    const name = nameOf(leftColumn, caption);

    ficha = ficha.with({
      code: readCode(labels, phrases, caption, doubts, sources),
      name: readName(name, doubts, sources),
    });

    // Un valor descartado, como una edad increíble, no deja recuadro.
    for (const field of FichaFields.all) {
      if (!ficha.has(field)) {
        sources.delete(field);
      }
    }

    doubts.push(...unsureValues(ficha, page, sources), ...cutValues(labels, phrases, sources));
    const photo = name !== null && ficha.photoLoaded ? photoAbove(name, caption) : null;
    return new FichaReading(ficha, doubts, rowsToRetry(ficha, labels, phrases), photo, sources, caption?.bounds ?? null);
  }

  static isCredibleAge(age: number): boolean {
    return age > 0 && age < 120;
  }
}

/** Los valores con alguna palabra leída con poca confianza o con cifras que no caben en su recuadro. */
function unsureValues(ficha: Ficha, page: OcrPage, sources: Sources): ReadingNote[] {
  const notes: ReadingNote[] = [];
  for (const [field, threshold] of unsureBelow) {
    const box = sources.get(field);
    const words = box === undefined ? [] : page.words.filter((w) => overlaps(w.bounds, box));
    if (words.some((w) => w.confidence !== undefined && w.confidence < threshold) || tooNarrow(ficha[field], words)) {
      notes.push(new ReadingNote(field, unsureReading));
    }
  }

  return notes;
}

/**
 * Un número de varias cifras en un recuadro demasiado estrecho para ellas: una cifra de más que
 * el OCR da con buena confianza, como el icono de alerta leído como un 4. De una sola cifra no se
 * mira: el 1 es igual de estrecho.
 */
function tooNarrow(value: Ficha[FichaField], words: readonly OcrWord[]): boolean {
  const digits = words.filter((w) => /[0-9]/.test(w.text));
  if (typeof value !== 'number' || value < 10 || digits.length === 0) {
    return false;
  }

  const box = digits.map((w) => w.bounds).reduce((all, b) => all.union(b));
  return box.width < minDigitWidth * box.height * String(value).length;
}

function overlaps(a: Box, b: Box): boolean {
  return a.x < b.right && b.x < a.right && a.y < b.bottom && b.y < a.bottom;
}

/**
 * Dónde cae la foto: un cuadrado centrado sobre el nombre. Se mide con la distancia del nombre
 * al código de debajo, que no cambia con las letras. El alto del nombre sí: una g o una tilde lo
 * estiran, el OCR por líneas le junta a veces el código, y con una foto estimada de más el
 * recorte acababa en la barra amarilla. Sin ese código, 13 veces el alto del nombre, lo que se
 * midió con Tesseract. Es una aproximación que la app ajusta luego mirando los píxeles.
 */
function photoAbove(name: Phrase, caption: Phrase | null): Box {
  const h = name.bounds.height;
  const pitch = caption === null ? 0 : caption.bounds.y - name.bounds.y;
  // Un código a más de dos alturas del nombre no es el que va debajo de él.
  const [side, gap] = pitch > 0 && pitch < 2 * h ? [pitch * photoSidePerPitch, pitch * photoGapPerPitch] : [h * 13, h];
  return new Box(name.bounds.centerX - side / 2, name.bounds.y - gap - side, side, side);
}

/** Dónde acaban los valores, que van alineados a la derecha: lo que da la mayoría. Null sin ninguno. */
function valuesRightOf(labels: Labels, phrases: readonly Phrase[]): number | null {
  const rights = [...labels.keys()]
    .map((field) => valueOf(field, labels, phrases))
    .filter((value) => value !== null)
    .map((value) => value.bounds.right);

  return rights.length === 0 ? null : median(rights);
}

/**
 * Los valores que acaban más de media letra antes que los demás. Un recuadro del juego sobre el
 * final de la columna deja leer solo el principio («Grand Sen», «Afroamer», un 15 por un 152) y el
 * OCR lo da con buena confianza. El código no se mira: puede venir de debajo de la foto, y uno
 * cortado ya no tiene forma de código. El género tampoco: «Ma» ya no es ninguno.
 */
function cutValues(labels: Labels, phrases: readonly Phrase[], sources: Sources): ReadingNote[] {
  const valuesRight = valuesRightOf(labels, phrases);
  return [FichaField.Residence, FichaField.Ethnicity, ...numericFields]
    .filter((field) => {
      const box = sources.get(field);
      return valuesRight !== null && box !== undefined && valuesRight - box.right > box.height / 2;
    })
    .map((field) => new ReadingNote(field, cutValue));
}

/**
 * Para cada número que falta, el recuadro de su etiqueta y el hueco donde debería estar
 * el valor. El borde derecho se saca de los que sí se leyeron.
 */
function rowsToRetry(ficha: Ficha, labels: Labels, phrases: readonly Phrase[]): RetryRow[] {
  const valuesRight = valuesRightOf(labels, phrases);
  if (valuesRight === null) {
    return [];
  }

  return numericFields
    .filter((field) => !ficha.has(field) && labels.has(field))
    .map((field) => {
      // Alto justo para no coger trozos de las filas de arriba y abajo. A lo ancho, el
      // valor cabe con holgura: tres cifras y el icono de alerta que llevan los ByC y BOLO.
      const label = labels.get(field)!.bounds;
      const h = label.height;
      return new RetryRow(
        field,
        new Box(label.x - h * 0.3, label.y - h * 0.2, label.width + h * 0.6, h * 1.4),
        new Box(valuesRight - h * 3, label.y - h * 0.2, h * 3.3, h * 1.4),
        h,
      );
    });
}

/**
 * Las etiquetas de la tabla están alineadas a la izquierda. Si algo más se parece a una
 * etiqueta (un apellido como "Polo", por ejemplo) se descarta por no estar en esa columna.
 */
function findLabels(phrases: readonly Phrase[]): Labels {
  const labels = new Map<FichaField, Phrase>();
  const looks = labelSpecs.map((spec) => ({ field: spec.field, matches: phrases.filter((p) => isLabel(p, spec.keyWords)) }));
  // Una frase que parece la etiqueta de dos campos es texto corrido, como «Edad 23, raza
  // caucásica» en un chat: en la ficha cada etiqueta va sola en su fila.
  const all = looks.flatMap((c) => c.matches);
  const prose = new Set(all.filter((p, i) => all.indexOf(p) !== i));
  const candidates = looks
    .map((c) => ({ field: c.field, matches: c.matches.filter((p) => !prose.has(p)) }))
    .filter((c) => c.matches.length > 0);

  if (candidates.length === 0) {
    return labels;
  }

  const unambiguous = candidates.filter((c) => c.matches.length === 1).map((c) => c.matches[0]!.bounds.x);
  const columnX = median(unambiguous.length > 0 ? unambiguous : candidates.flatMap((c) => c.matches).map((p) => p.bounds.x));

  for (const { field, matches } of candidates) {
    const closest = [...matches].sort((a, b) => Math.abs(a.bounds.x - columnX) - Math.abs(b.bounds.x - columnX))[0]!;
    if (Math.abs(closest.bounds.x - columnX) <= closest.bounds.height * maxLabelDrift) {
      labels.set(field, closest);
    }
  }

  // Una etiqueta suelta no es la tabla: «Edad 23» o «Raza: caucásica» en el chat llevan el valor
  // dentro de la misma frase. En la ficha cada etiqueta tiene el suyo a la derecha.
  const withValue = [...labels.keys()].filter((field) => valuesOf(field, labels, phrases).length > 0);
  return withValue.length >= minTableRows ? labels : new Map();
}

function isLabel(phrase: Phrase, keyWords: readonly string[]): boolean {
  const words = phrase.key.split(' ');
  return words.length <= 4 && words.some((w) => keyWords.some((k) => TextKey.resembles(w, k)));
}

function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
}

function valueOf(field: FichaField, labels: Labels, phrases: readonly Phrase[]): Phrase | null {
  return valuesOf(field, labels, phrases)[0] ?? null;
}

/** Lo que hay a la derecha de la etiqueta en su renglón, de derecha a izquierda. */
function valuesOf(field: FichaField, labels: Labels, phrases: readonly Phrase[]): Phrase[] {
  const label = labels.get(field);
  if (label === undefined) {
    return [];
  }

  return phrases
    .filter((p) => p !== label && p.bounds.x > label.bounds.right && p.sharesRowWith(label))
    .sort((a, b) => b.bounds.right - a.bounds.right);
}

/** Todo lo que hay a la derecha de la etiqueta, por si el OCR parte el valor en trozos. */
function readText(field: FichaField, labels: Labels, phrases: readonly Phrase[], sources: Sources): string | null {
  const parts = valuesOf(field, labels, phrases).sort((a, b) => a.bounds.x - b.bounds.x);
  const value = parts.map((p) => p.text.trim()).join(' ');
  if (value.length === 0) {
    return null;
  }

  sources.set(field, parts.map((p) => p.bounds).reduce((all, box) => all.union(box)));
  return value;
}

function readNumber(field: FichaField, labels: Labels, phrases: readonly Phrase[], sources: Sources): number | null {
  for (const phrase of valuesOf(field, labels, phrases)) {
    const number = OcrValues.number(phrase.text);
    if (number !== null) {
      sources.set(field, phrase.bounds);
      return number;
    }
  }

  return null;
}

function readSex(labels: Labels, phrases: readonly Phrase[], doubts: ReadingNote[], sources: Sources): Sex {
  const text = readText(FichaField.Sex, labels, phrases, sources);
  if (text === null) {
    return Sex.Unknown;
  }

  const sex = OcrValues.sex(text);
  if (sex === Sex.Unknown) {
    doubts.push(new ReadingNote(FichaField.Sex, `No reconozco el género «${text}».`));
  }

  return sex;
}

function readAge(labels: Labels, phrases: readonly Phrase[], doubts: ReadingNote[], sources: Sources): number | null {
  const age = readNumber(FichaField.Age, labels, phrases, sources);
  if (age === null || FichaReader.isCredibleAge(age)) {
    return age;
  }

  doubts.push(new ReadingNote(FichaField.Age, `La edad leída (${age}) no es creíble.`));
  return null;
}

function readCode(labels: Labels, phrases: readonly Phrase[], caption: Phrase | null, doubts: ReadingNote[], sources: Sources): string {
  const value = valueOf(FichaField.Code, labels, phrases);
  const fromTable = value === null ? null : OcrValues.code(value.text);
  const fromCaption = caption === null ? null : OcrValues.code(caption.text);
  const code = fromTable ?? fromCaption;

  if (code === null) {
    return '';
  }

  const source = fromTable === null ? caption : value;
  if (source !== null) {
    sources.set(FichaField.Code, source.bounds);
  }

  if (fromTable !== null && fromCaption !== null && fromTable !== fromCaption) {
    doubts.push(new ReadingNote(FichaField.Code, codesDiffer(fromTable, fromCaption)));
  } else if (fromTable === null) {
    // El pie de la foto es la letra más pequeña de la ficha y no hay con qué contrastarlo.
    doubts.push(new ReadingNote(FichaField.Code, 'El código solo se ha leído bajo la foto; compruébalo.'));
  } else if (/[0-9]/.test(code)) {
    doubts.push(new ReadingNote(FichaField.Code, codeHasDigits));
  }

  return code;
}

/**
 * Lo que queda a la izquierda de la tabla: la foto, el nombre y el código. Sin etiquetas
 * se toma el primer tercio, que es lo que ocupa esa columna en la ficha. Sin etiquetas ni
 * títulos de la ficha no hay ficha: lo de la izquierda sería el chat o el mapa del juego.
 */
function leftColumnOf(page: OcrPage, phrases: readonly Phrase[], labels: Labels): Phrase[] {
  if (labels.size === 0 && !phrases.some(isFichaHeading)) {
    return [];
  }

  const tableStart = labels.size > 0 ? Math.min(...[...labels.values()].map((l) => l.bounds.x)) : page.width / 3;

  return phrases
    .filter((p) => p.bounds.right < tableStart)
    .filter((p) => !headings.some((h) => p.key.includes(h)));
}

/**
 * El «Editar ficha» que sale en lugar de la foto cuando no carga. Es de la letra más pequeña de la
 * ficha y en una captura reducida sale como «Edta ficha» o «Edltar ficna»; si no se reconoce, la
 * ficha pasa por tener foto sin ningún aviso. Se compara palabra a palabra, con más margen en la
 * primera: la frase entera se parece también a algún nombre («Edita Rica»).
 */
function isNoPhotoText(phrase: Phrase): boolean {
  const [first, second, ...rest] = phrase.key.split(' ');
  const resembles = rest.length === 0 && TextKey.distance(first ?? '', 'editar') <= 2 && TextKey.resembles(second ?? '', 'ficha');
  return resembles || phrase.key.includes('editar ficha');
}

/** Un título de la ficha solo en su línea; en una frase del chat («te paso la ficha gubernamental») no cuenta. */
function isFichaHeading(phrase: Phrase): boolean {
  return phrase.key.split(' ').length <= 3 && fichaHeadings.some((h) => phrase.key.includes(h));
}

/**
 * El código pequeño bajo la foto. Cualquier palabra de cuatro letras lo parece, así que gana
 * la que está a la altura de la tabla (con dos fichas pegadas, la otra queda fuera), luego la
 * que lleva almohadilla y, si no, la más baja de la columna.
 */
function captionOf(leftColumn: readonly Phrase[], labels: Labels): Phrase | null {
  const hash = (p: Phrase) => (p.text.trimStart().startsWith('#') ? 1 : 0);
  const table = tableSpan(labels);
  const besideTable = (p: Phrase) => (table !== null && p.bounds.centerY >= table.top && p.bounds.centerY <= table.bottom ? 1 : 0);

  return (
    leftColumn
      .filter((p) => p.words.length === 1 && OcrValues.code(p.text) !== null)
      .sort((a, b) => besideTable(b) - besideTable(a) || hash(b) - hash(a) || b.bounds.bottom - a.bounds.bottom)[0] ?? null
  );
}

/** De la primera etiqueta a la última, con dos alturas de letra de margen. Null sin etiquetas. */
function tableSpan(labels: Labels): { top: number; bottom: number } | null {
  const rows = [...labels.values()].map((label) => label.bounds);
  if (rows.length === 0) {
    return null;
  }

  const margin = 2 * median(rows.map((row) => row.height));
  return { top: Math.min(...rows.map((row) => row.y)) - margin, bottom: Math.max(...rows.map((row) => row.bottom)) + margin };
}

/**
 * El nombre va justo encima del código pequeño. Si el código no se ha leído, se coge el
 * texto más grande de la columna izquierda, que en la ficha siempre es el nombre.
 */
function nameOf(leftColumn: readonly Phrase[], caption: Phrase | null): Phrase | null {
  const candidates = leftColumn.filter((p) => OcrValues.looksLikeName(p.text));

  if (caption === null) {
    return candidates.sort((a, b) => b.bounds.height - a.bounds.height)[0] ?? null;
  }

  return (
    candidates
      .filter((p) => p.bounds.centerY < caption.bounds.y)
      .filter((p) => Math.abs(p.bounds.centerX - caption.bounds.centerX) < Math.max(p.bounds.width, caption.bounds.width))
      .sort((a, b) => b.bounds.bottom - a.bounds.bottom)[0] ?? null
  );
}

function readName(name: Phrase | null, doubts: ReadingNote[], sources: Sources): string {
  if (name === null) {
    return '';
  }

  const text = OcrValues.name(name.text);
  if (!text.includes(' ')) {
    doubts.push(new ReadingNote(FichaField.Name, 'Solo he leído una palabra del nombre.'));
  }

  sources.set(FichaField.Name, name.bounds);
  return text;
}
