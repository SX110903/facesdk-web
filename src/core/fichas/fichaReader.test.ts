import { describe, expect, it } from 'vitest';
import { Box, OcrPage, OcrWord } from '../ocr/ocrPage';
import { Ficha, FichaField, FichaFields, Sex } from './ficha';
import { FichaReader } from './fichaReader';
import { cutValue, ReadingNote, unsureReading } from './fichaReading';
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
  it('flags values that end before the others, as when a box covers the end of the column', () => {
    // Un recuadro tapa el final de las filas de residencia y edad: se lee «Grand Sen» y un 4 por un 40.
    const page = new MdcCapture({ residence: 'Grand Sen', age: '4' }).toPage();
    const shifted = page.words.map((w) =>
      ['Grand', 'Sen', '4'].includes(w.text) ? new OcrWord(w.text, new Box(w.bounds.x - 40, w.bounds.y, w.bounds.width, w.bounds.height)) : w,
    );

    const reading = FichaReader.read(new OcrPage(shifted, page.width, page.height));

    expect(reading.ficha.residence).toBe('Grand Sen');
    expect(reading.notes.filter((n) => n.message === cutValue).map((n) => n.field)).toEqual([FichaField.Residence, FichaField.Age]);
  });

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

  it.each([['Edtar ficha'], ['Edltar ficna'], ['Editar Sicha'], ['Edtar fica'], ['Edta ficha']])(
    'notices the missing photo when its text is read as %s',
    (text) => {
      // Lo que dio el OCR en capturas reducidas a la mitad (la vista previa de Discord) y en JPEG.
      const page = merge(new MdcCapture({ name: 'Iker Soto' }).toPage(), new PageBuilder().text(text, 94, 125, 6));

      expect(FichaReader.read(page).ficha.photoLoaded).toBe(false);
    },
  );

  it('keeps the photo of someone whose name looks a bit like the text of a missing one', () => {
    const ficha = FichaReader.read(new MdcCapture({ name: 'Edita Rica' }).toPage()).ficha;

    expect(ficha.name).toBe('Edita Rica');
    expect(ficha.photoLoaded).toBe(true);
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

  it.each([
    ['3', '0', 3, 0],
    ['7', '4', 7, 4],
    ['0', '5', 0, 5],
  ])('keeps ByC %s and BOLO %s apart when both alert icons come back as one tall box', (activeByC, bolos, byc, bolo) => {
    // Lo que dio el OCR de un recorte real: los dos iconos, una «A» de 38 px que abarca las dos filas.
    const page = new MdcCapture({ activeByC, bolos, arrests: '4' }).toPage();
    const icon = new OcrWord('A', new Box(1031, 348, 19, 38), 82.5);

    const { ficha } = FichaReader.read(new OcrPage([...page.words, icon], page.width, page.height));

    expect([ficha.activeByC, ficha.bolos]).toEqual([byc, bolo]);
  });

  it.each([
    ['44', 8, 75.3],
    ['41', 4, 98.9],
  ])('flags %s read in a box too narrow for two digits', (bolos, width, confidence) => {
    const page = narrowed(new MdcCapture({ bolos }).toPage(), bolos, width, confidence);

    const reading = FichaReader.read(page);

    expect(reading.ficha.bolos).toBe(Number(bolos));
    expect(reading.notes).toEqual([new ReadingNote(FichaField.Bolos, unsureReading)]);
  });

  it('trusts an 11 as wide as it is tall', () => {
    const page = narrowed(new MdcCapture({ bolos: '11' }).toPage(), '11', 10, 99);

    expect(FichaReader.read(page).notes).toEqual([]);
  });

  it('takes nothing from a capture without the table or the ficha titles', () => {
    // El chat y el minimapa del juego: nada de eso es el nombre de la ficha.
    const page = new PageBuilder()
      .text('Edward Johnson dice: vamos al banco', 20, 20, 14)
      .text('Mission Row', 300, 880, 18)
      .text('Sinner St', 300, 905, 22)
      .build(1920, 1080);

    const reading = FichaReader.read(page);

    expect(reading.missingFields).toEqual(FichaFields.all);
    expect(reading.photo).toBeNull();
  });

  it('takes nothing from a chat that names two fields in a line', () => {
    const page = new PageBuilder()
      .text('Edward Johnson', 25, 108, 12)
      .text('Lucia Cano', 25, 152, 12)
      .text('código PLMX, 21 años', 401, 171, 16)
      .text('Edad 23, raza caucásica', 401, 224, 15)
      .build(1920, 1080);

    expect(FichaReader.read(page).missingFields).toEqual(FichaFields.all);
  });

  it.each([['Edad 23'], ['raza caucásica'], ['Residencia: Rancho'], ['Edad: 23|Raza: caucásica']])(
    'takes nothing from a chat with lines that look like labels (%s)',
    (lines) => {
      // Discord: los nombres de la barra lateral a la izquierda y los mensajes, que se repiten, en x = 400.
      const builder = new PageBuilder().text('Edward Johnson', 24, 108, 12).text('Lucia Cano', 24, 152, 12);
      ['te paso la ficha ahora', ...lines.split('|')].forEach((line, i) => builder.text(line, 400, 68 + i * 52, 16));

      expect(FichaReader.read(builder.build(1920, 1080)).missingFields).toEqual(FichaFields.all);
    },
  );

  it('reads the first of two fichas pasted one under the other', () => {
    const first = new MdcCapture({ name: 'Dario Fuentes', identification: '#PLMX', caption: '#PLMX' }).toPage();
    const second = new MdcCapture({ name: 'Ana Ruiz', identification: '#ZMHB', caption: '#ZMHB' }).toPage();
    const below = second.words.map((w) => new OcrWord(w.text, new Box(w.bounds.x, w.bounds.y + 432, w.bounds.width, w.bounds.height)));

    const reading = FichaReader.read(new OcrPage([...first.words, ...below], 1185, 864));

    expect(reading.ficha.name).toBe('Dario Fuentes');
    expect(reading.ficha.code).toBe('#PLMX');
    expect(reading.notes).toEqual([]);
  });
});

/** La página con el valor text en un recuadro de width x 10 px y esa confianza, como lo da el OCR. */
function narrowed(page: OcrPage, text: string, width: number, confidence: number): OcrPage {
  const words = page.words.map((w) => (w.text === text ? new OcrWord(text, new Box(w.bounds.right - width, w.bounds.y + 1, width, 10), confidence) : w));
  return new OcrPage(words, page.width, page.height);
}
