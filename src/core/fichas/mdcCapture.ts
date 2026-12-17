import { Box, OcrPage, OcrWord } from '../ocr/ocrPage';

const labelX = 438;
const valueRight = 1072;
const photoCenterX = 204;

/**
 * Simula lo que devuelve el OCR de una captura de la Ficha Gubernamental. Las posiciones
 * están sacadas de una captura real de 1185x433; los valores por defecto son inventados.
 */
export class MdcCapture {
  readonly name: string = 'Iker Soto';
  readonly caption: string | null = '#KQRT';
  readonly identification: string | null = '#KQRT';
  readonly gender: string = 'Masculino';
  readonly residence: string = 'Chamber';
  readonly age: string = '23';
  readonly ethnicity: string = 'Afroamericano';
  readonly activeByC: string | null = '1';
  readonly bolos: string | null = '0';
  readonly arrests: string | null = '2';
  readonly brokenPhoto: boolean = false;
  readonly alertIcons: boolean = false;

  readonly identificationLabel: string = 'Identificación';
  readonly phoneLabel: string = 'Télefono';
  readonly genderLabel: string = 'Género';
  readonly arrestsLabel: string = 'Nº de arrestos';

  constructor(init: Partial<MdcCapture> = {}) {
    Object.assign(this, init);
  }

  toPage(): OcrPage {
    const page = new PageBuilder();

    page.text('Mobile Data Computer', 0, 0, 14);
    page.text('Ficha Gubernamental', 478, 62, 20);
    page.text('Información personal', 425, 153, 20);

    if (this.brokenPhoto) {
      page.text('Editar ficha', 94, 125, 12);
    }

    page.centered(this.name, photoCenterX, 377, 22);
    if (this.caption !== null) {
      page.centered(this.caption, photoCenterX, 402, 10);
    }

    row(page, 182, this.identificationLabel, this.identification);
    row(page, 200, this.phoneLabel, '0');
    row(page, 218, this.genderLabel, this.gender);
    row(page, 236, 'Residencia', this.residence);
    row(page, 254, 'Edad', this.age);
    row(page, 272, 'Raza', this.ethnicity);

    row(page, 354, 'ByC Activos', this.alertIcons && this.activeByC !== null ? 'A ' + this.activeByC : this.activeByC);
    row(page, 372, 'BOLO Relacionados', this.alertIcons && this.bolos !== null ? 'A ' + this.bolos : this.bolos);
    row(page, 390, this.arrestsLabel, this.arrests);

    return page.build(1185, 433);
  }
}

function row(page: PageBuilder, y: number, label: string, value: string | null): void {
  page.text(label, labelX, y, 13);
  if (value !== null) {
    page.rightAligned(value, valueRight, y, 13);
  }
}

const charWidth = 0.55;
const spaceWidth = 0.35;

export class PageBuilder {
  private readonly words: OcrWord[] = [];

  text(text: string, x: number, y: number, height: number): this {
    for (const word of text.split(' ')) {
      const width = word.length * height * charWidth;
      this.words.push(new OcrWord(word, new Box(x, y, width, height)));
      x += width + height * spaceWidth;
    }

    return this;
  }

  rightAligned(text: string, right: number, y: number, height: number): this {
    return this.text(text, right - widthOf(text, height), y, height);
  }

  centered(text: string, centerX: number, y: number, height: number): this {
    return this.text(text, centerX - widthOf(text, height) / 2, y, height);
  }

  build(width: number, height: number): OcrPage {
    return new OcrPage(this.words, width, height);
  }
}

function widthOf(text: string, height: number): number {
  const words = text.split(' ');
  return words.reduce((sum, w) => sum + w.length * height * charWidth, 0) + (words.length - 1) * height * spaceWidth;
}
