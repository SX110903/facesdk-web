import { createCanvas } from '@napi-rs/canvas';
import { describe, expect, it } from 'vitest';
import { BarHeight, BarLeft, BarTop, BarWidth, FichaImage, FichaWidth } from '../../bench/corpus/fichaImage';
import { fromCanvas } from '../../bench/nodeOcr';
import { CaptureReader } from '../core/fichas/captureReader';
import { FichaField, FichaFields } from '../core/fichas/ficha';
import { codesDiffer } from '../core/fichas/fichaReading';
import { MdcCapture } from '../core/fichas/mdcCapture';
import type { Composite } from '../core/ocr/composite';
import { OcrPage } from '../core/ocr/ocrPage';
import type { RgbaImage } from '../core/ocr/rgbaImage';
import type { ImagePreparation, OcrLine, TextRecognizer } from '../core/ocr/textRecognizer';
import { coveredEnd, readFicha, smallCapture } from './readFicha';

/** Da la página que diga pageFor para cada imagen y apunta qué imágenes ha leído entera. */
class StubRecognizer implements TextRecognizer {
  readonly pages: { width: number; height: number; headerBottom: number | undefined }[] = [];

  constructor(private readonly pageFor: (image: RgbaImage) => OcrPage = () => new MdcCapture().toPage()) {}

  recognize(image: RgbaImage, _preparation: ImagePreparation, _signal?: AbortSignal, headerBottom?: number): Promise<OcrPage> {
    this.pages.push({ width: image.width, height: image.height, headerBottom });
    return Promise.resolve(this.pageFor(image));
  }

  recognizeComposite(_image: RgbaImage, composite: Composite): Promise<OcrPage> {
    return Promise.resolve(new OcrPage([], composite.width, composite.height));
  }

  recognizeLine(): Promise<OcrLine> {
    return Promise.resolve({ text: '', confidence: 0 });
  }
}

function capture(scale = 1): RgbaImage {
  return fromCanvas(new FichaImage({ scale }).toCanvas());
}

describe('readFicha', () => {
  it('reads the ficha cropped, leaving out what is above the bar', async () => {
    const recognizer = new StubRecognizer();

    const { area, reading } = await readFicha(capture(), new CaptureReader(recognizer));

    expect(area?.x).toBe(BarLeft);
    expect(reading.isComplete).toBe(true);
    expect(recognizer.pages).toEqual([{ width: BarWidth, height: area!.height, headerBottom: BarTop + BarHeight }]);
  });

  it('reads the whole capture when the crop gives almost nothing', async () => {
    // Un recorte que se queda en la barra, como el que daba un filtro del juego.
    const recognizer = new StubRecognizer((image) => (image.width === FichaWidth ? new MdcCapture().toPage() : OcrPage.empty));

    const { area, reading } = await readFicha(capture(), new CaptureReader(recognizer));

    expect(area).toBeNull();
    expect(reading.isComplete).toBe(true);
    expect(recognizer.pages.map((page) => page.width)).toEqual([BarWidth, FichaWidth]);
  });

  it.each([[0.5], [0.7]])('marks every field of a ficha at x%s, behind the notes it already had', async (scale) => {
    // La vista previa de Discord (x0,5) o una pantalla pequeña: cada campo enseña su primera nota.
    const page = new MdcCapture({ identification: '#QGSH', caption: '#OOSH' }).toPage();

    const { reading } = await readFicha(capture(scale), new CaptureReader(new StubRecognizer(() => page)));

    expect(reading.isComplete).toBe(true);
    expect(FichaFields.all.map((field) => reading.notes.find((note) => note.field === field)?.message)).toEqual(
      FichaFields.all.map((field) => (field === FichaField.Code ? codesDiffer('#QGSH', '#OOSH') : smallCapture)),
    );
  });

  it('trusts a ficha at x0.8, from a 1536x864 screen', async () => {
    const { reading } = await readFicha(capture(0.8), new CaptureReader(new StubRecognizer()));

    expect(reading.notes).toEqual([]);
  });

  it('does not take a ficha cut by the edge of the screen for a small one', async () => {
    const whole = new FichaImage().toCanvas();
    const cut = createCanvas(900, whole.height);
    cut.getContext('2d').drawImage(whole, 0, 0);

    const { reading } = await readFicha(fromCanvas(cut), new CaptureReader(new StubRecognizer()));

    expect(reading.notes).toEqual([]);
  });

  it('marks every field when boxes cover both ends of the bar', async () => {
    const frame = createCanvas(1920, 1080);
    const context = frame.getContext('2d');
    // Un recuadro del color de la ventana sobre los primeros 280 px de la barra, que esconde el logo,
    // y otro negro al 90 % sobre los últimos 150, que la deja tan apagada como el fondo: no se sabe
    // cuánto falta por cada lado.
    context.fillStyle = 'rgb(20, 20, 22)';
    context.fillRect(0, 0, 1920, 1080);
    context.drawImage(new FichaImage().toCanvas(), 500, 300);
    context.fillStyle = 'rgb(18, 18, 18)';
    context.fillRect(300, 200, 486, 100 + BarTop + BarHeight + 60);
    context.fillStyle = 'rgba(0, 0, 0, 0.9)';
    context.fillRect(500 + BarLeft + BarWidth - 150, 200, 400, 100 + BarTop + BarHeight + 6);

    const { reading } = await readFicha(fromCanvas(frame), new CaptureReader(new StubRecognizer()));

    expect(reading.isComplete).toBe(true);
    expect(reading.notes.map((note) => note.message)).toEqual(FichaFields.all.map(() => coveredEnd));
  });

  it('reads a big ficha at the usual size and gives its boxes in pixels of the capture', async () => {
    const recognizer = new StubRecognizer();

    const { reading } = await readFicha(capture(2), new CaptureReader(recognizer));

    // La ficha a x2 se lee reducida a la mitad; MdcCapture pone la edad en (1057,7, 254) de 14,3 x 13.
    expect(recognizer.pages[0]).toMatchObject({ width: BarWidth, headerBottom: BarTop + BarHeight });
    const age = reading.sources.get(FichaField.Age)!;
    expect([age.x, age.y, age.width, age.height].map(Math.round)).toEqual([2115, 508, 29, 26]);
    expect(reading.notes).toEqual([]);
  });
});
