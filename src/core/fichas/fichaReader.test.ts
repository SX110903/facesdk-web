import { describe, expect, it } from 'vitest';
import { Box, OcrPage, OcrWord } from '../ocr/ocrPage';
import { Ficha, FichaField, FichaFields, Sex } from './ficha';
import { FichaReader } from './fichaReader';
import { unsureReading } from './fichaReading';
import { MdcCapture, PageBuilder } from './mdcCapture';

function expectInRange(value: number, low: number, high: number): void {
  expect(value).toBeGreaterThanOrEqual(low);
  expect(value).toBeLessThanOrEqual(high);
}

function merge(page: OcrPage, extra: PageBuilder): OcrPage {
  return new OcrPage([...page.words, ...extra.build(page.width, page.height).words], page.width, page.height);
}

function withConfidence(page: OcrPage, text: string, confidence: number): OcrPage {
  const words = page.words.map((w) => (w.text === text ? new OcrWord(w.text, w.bounds, confidence) : w));
  return new OcrPage(words, page.width, page.height);
}

describe('FichaReader', () => {
  it('flags values read with little confidence', () => {
    let page = withConfidence(new MdcCapture().toPage(), 'Soto', 20);
    page = withConfidence(page, 'Chamber', 49);
    page = withConfidence(page, '2', 69);

    const reading = FichaReader.read(page);

    expect(reading.ficha.name).toBe('Iker Soto');
    expect(reading.notes.filter((n) => n.message === unsureReading).map((n) => n.field)).toEqual([
      FichaField.Name,
      FichaField.Residence,
      FichaField.Arrests,
    ]);
  });

  it('trusts values read with enough confidence', () => {
    let page = withConfidence(new MdcCapture().toPage(), 'Soto', 50);
    page = withConfidence(page, '#KQRT', 5);
    page = withConfidence(page, '2', 70);

    expect(FichaReader.read(page).notes).toEqual([]);
  });

  it('reads every field of a clean capture', () => {
    const reading = FichaReader.read(new MdcCapture().toPage());

    const expected = new Ficha({
      name: 'Iker Soto',
      code: '#KQRT',
      sex: Sex.Male,
      age: 23,
      ethnicity: 'Afroamericano',
      residence: 'Chamber',
      activeByC: 1,
      bolos: 0,
      arrests: 2,
      photoLoaded: true,
    });
    expect(reading.ficha).toEqual(expected);
    expect(reading.notes).toEqual([]);
  });

  it('keeps values of several words', () => {
    const capture = new MdcCapture({ name: 'Hugo Ferrer', residence: 'Torre Davis', ethnicity: 'Hispana' });

    const ficha = FichaReader.read(capture.toPage()).ficha;

    expect(ficha.name).toBe('Hugo Ferrer');
    expect(ficha.residence).toBe('Torre Davis');
    expect(ficha.ethnicity).toBe('Hispana');
  });

  it('knows roughly where the photo is', () => {
    // En la captura medida, la foto va de (88, 130) a (318, 360).
    const photo = FichaReader.read(new MdcCapture().toPage()).photo;

    expect(photo).not.toBeNull();
    expectInRange(photo!.centerX, 190, 220);
    expectInRange(photo!.bottom, 345, 370);
    expectInRange(photo!.width, 200, 320);
  });

  // PaddleOCR mide la línea entera: con una g, el recuadro del nombre baja hasta tocar el código.
  // Con el lado sacado del alto del nombre salía una foto de 364 px que se comía la barra amarilla.
  it('places the photo by the code under the name, not by how tall the name was read', () => {
    const page = new MdcCapture({ name: 'Noelia Ortega' }).toPage();
    const tall = page.words.map((w) => (w.bounds.y === 377 ? new OcrWord(w.text, new Box(w.bounds.x, 377, w.bounds.width, 28)) : w));

    const photo = FichaReader.read(new OcrPage(tall, page.width, page.height)).photo;

    expect(photo).not.toBeNull();
    expectInRange(photo!.centerX, 190, 220);
    expectInRange(photo!.bottom, 350, 370);
    expectInRange(photo!.width, 210, 250);
  });

  it('has no photo when the ficha does not load it', () => {
    expect(FichaReader.read(new MdcCapture({ brokenPhoto: true }).toPage()).photo).toBeNull();
  });

  it('notices when the photo does not load', () => {
    const capture = new MdcCapture({ name: 'Marta Vidal', gender: 'Femenino', brokenPhoto: true });

    const ficha = FichaReader.read(capture.toPage()).ficha;

    expect(ficha.photoLoaded).toBe(false);
    expect(ficha.sex).toBe(Sex.Female);
    expect(ficha.name).toBe('Marta Vidal');
  });

  it('understands labels read without accents', () => {
    const capture = new MdcCapture({
      identificationLabel: 'Identificacion',
      phoneLabel: 'Telefono',
      genderLabel: 'Genero',
      arrestsLabel: 'N° de arrestos',
      ethnicity: 'Caucasica',
    });

    const reading = FichaReader.read(capture.toPage());

    expect(reading.isComplete).toBe(true);
    expect(reading.ficha.ethnicity).toBe('Caucásica');
  });

  it('reads numbers next to the alert icon', () => {
    const capture = new MdcCapture({ alertIcons: true, activeByC: '1', bolos: 'O' });

    const ficha = FichaReader.read(capture.toPage()).ficha;

    expect(ficha.activeByC).toBe(1);
    expect(ficha.bolos).toBe(0);
  });

  it('warns when the two codes disagree', () => {
    const capture = new MdcCapture({ identification: '#PLMX', caption: '#PLNX' });

    const reading = FichaReader.read(capture.toPage());

    expect(reading.ficha.code).toBe('#PLMX');
    expect(reading.fieldsToReview).toContain(FichaField.Code);
  });

  it('takes the code under the photo when the table one is missing', () => {
    const capture = new MdcCapture({ identification: null, caption: '#WRTE' });

    expect(FichaReader.read(capture.toPage()).ficha.code).toBe('#WRTE');
  });

  it('marks the code when only the caption gives it', () => {
    const capture = new MdcCapture({ identification: 'HOOQBE', caption: '#OOBE' });

    const reading = FichaReader.read(capture.toPage());

    expect(reading.ficha.code).toBe('#OOBE');
    expect(reading.fieldsToReview).toContain(FichaField.Code);
  });

  it('trusts the code of the table when the caption is unreadable', () => {
    const capture = new MdcCapture({ identification: '#WVRR', caption: 'FPNVRR' });

    const reading = FichaReader.read(capture.toPage());

    expect(reading.ficha.code).toBe('#WVRR');
    expect(reading.notes).toEqual([]);
  });

  it('finds the name without the code under it', () => {
    const capture = new MdcCapture({ caption: null, name: 'Dario Fuentes' });

    expect(FichaReader.read(capture.toPage()).ficha.name).toBe('Dario Fuentes');
  });

  it('does not mistake a name for a label', () => {
    const capture = new MdcCapture({ name: 'Marco Polo', bolos: '3' });

    const ficha = FichaReader.read(capture.toPage()).ficha;

    expect(ficha.name).toBe('Marco Polo');
    expect(ficha.bolos).toBe(3);
  });

  it('joins a value the OCR split in two', () => {
    const page = new MdcCapture({ residence: 'Davis' }).toPage();
    const split = new PageBuilder().text('Torre', 900, 236, 13);

    const ficha = FichaReader.read(merge(page, split)).ficha;

    expect(ficha.residence).toBe('Torre Davis');
  });

  it('ignores label lookalikes outside the table', () => {
    const withoutAgeLabel = new MdcCapture().toPage();
    const page = new OcrPage(
      withoutAgeLabel.words.filter((w) => w.text !== 'Edad'),
      withoutAgeLabel.width,
      withoutAgeLabel.height,
    );
    const stray = new PageBuilder().text('Edad', 100, 300, 13).text('40', 160, 300, 13);

    const ficha = FichaReader.read(merge(page, stray)).ficha;

    expect(ficha.age).toBeNull();
    expect(ficha.name).toBe('Iker Soto');
  });

  it('rejects an age nobody has', () => {
    const reading = FichaReader.read(new MdcCapture({ age: '230' }).toPage());

    expect(reading.ficha.age).toBeNull();
    expect(reading.fieldsToReview).toContain(FichaField.Age);
  });

  it('flags a gender it does not recognise', () => {
    const reading = FichaReader.read(new MdcCapture({ gender: 'Xyz' }).toPage());

    expect(reading.ficha.sex).toBe(Sex.Unknown);
    expect(reading.notes.some((n) => n.field === FichaField.Sex && n.message.includes('Xyz'))).toBe(true);
  });

  it('points at where a lost number should be', () => {
    const reading = FichaReader.read(new MdcCapture({ arrests: null }).toPage());

    expect(reading.rowsToRetry).toHaveLength(1);
    const row = reading.rowsToRetry[0]!;
    expect(row.field).toBe(FichaField.Arrests);
    expectInRange(row.value.right, 1072, 1080);
    expectInRange(row.value.centerY, 390, 403);
  });

  it('an unreadable capture lists every field as missing', () => {
    const reading = FichaReader.read(OcrPage.empty);

    expect(reading.missingFields).toEqual(FichaFields.all);
    expect(reading.ficha.photoLoaded).toBe(true);
  });

  it('sources point at the value boxes', () => {
    const page = new MdcCapture().toPage();
    const wordAt = (text: string, y: number) => page.words.find((w) => w.text === text && w.bounds.y === y)!.bounds;

    const reading = FichaReader.read(page);

    expect(reading.sources.get(FichaField.Arrests)).toEqual(wordAt('2', 390));
    expect(reading.sources.get(FichaField.Code)).toEqual(wordAt('#KQRT', 182));
    expect(reading.captionCode).toEqual(wordAt('#KQRT', 402));
  });

  it('takes the source of the code from under the photo when the table lacks it', () => {
    const reading = FichaReader.read(new MdcCapture({ identification: null }).toPage());

    expect(reading.captionCode).not.toBeNull();
    expect(reading.sources.get(FichaField.Code)).toBe(reading.captionCode);
  });

  it('leaves out the source of a rejected value', () => {
    const reading = FichaReader.read(new MdcCapture({ age: '230', gender: 'Xyz' }).toPage());

    expect(reading.sources.has(FichaField.Age)).toBe(false);
    expect(reading.sources.has(FichaField.Sex)).toBe(false);
    expect(reading.sources.has(FichaField.Residence)).toBe(true);
  });
});
