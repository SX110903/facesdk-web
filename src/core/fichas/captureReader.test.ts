import { describe, expect, it } from 'vitest';
import type { Composite } from '../ocr/composite';
import { type Box, OcrPage } from '../ocr/ocrPage';
import { RgbaImage } from '../ocr/rgbaImage';
import { ImagePreparation, type OcrLine, type TextRecognizer } from '../ocr/textRecognizer';
import { CaptureReader } from './captureReader';
import { FichaField } from './ficha';
import { FichaReader } from './fichaReader';
import { codeHasDigits, codesDiffer, ReadingNote } from './fichaReading';
import { MdcCapture, PageBuilder } from './mdcCapture';

const codeAlphabet = '#ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

// El reconocedor de prueba no mira los píxeles.
const image = new RgbaImage(1, 1, new Uint8ClampedArray(4));

// En MdcCapture el código bajo la foto queda a la izquierda y el de la tabla, a la derecha.
const underPhoto = (area: Box) => area.centerX < 600;

/** Devuelve páginas preparadas. Para la composición escribe cada texto en su fila. */
class ScriptedRecognizer implements TextRecognizer {
  readonly calls: string[] = [];
  readonly headers: (number | undefined)[] = [];
  readonly lineCalls: { area: Box; alphabet: string }[] = [];
  line: (area: Box) => OcrLine = () => ({ text: '', confidence: 0 });

  constructor(
    private readonly first: OcrPage,
    private readonly second: OcrPage,
    private readonly compositeText: readonly string[] = [],
  ) {}

  recognize(_image: RgbaImage, preparation: ImagePreparation, _signal?: AbortSignal, headerBottom?: number): Promise<OcrPage> {
    this.calls.push(preparation);
    this.headers.push(headerBottom);
    return Promise.resolve(this.calls.length === 1 ? this.first : this.second);
  }

  recognizeComposite(_image: RgbaImage, composite: Composite): Promise<OcrPage> {
    this.calls.push('composite');
    const page = new PageBuilder();
    this.compositeText.forEach((text, row) => {
      const label = composite.pieces[2 * row]!.target;
      page.text(text, label.x, label.y + 4, 13);
    });

    return Promise.resolve(page.build(composite.width, composite.height));
  }

  recognizeLine(_image: RgbaImage, area: Box, alphabet: string): Promise<OcrLine> {
    this.lineCalls.push({ area, alphabet });
    return Promise.resolve(this.line(area));
  }
}

describe('CaptureReader', () => {
  it('reads once when the first pass is enough', async () => {
    const recognizer = new ScriptedRecognizer(new MdcCapture().toPage(), OcrPage.empty);

    const reading = await new CaptureReader(recognizer).read(image);

    expect(reading.isComplete).toBe(true);
    expect(recognizer.calls).toEqual([ImagePreparation.HighContrast]);
  });

  it('fills the gaps with the original image', async () => {
    const partial = new MdcCapture({ residence: '' }).toPage();
    const recognizer = new ScriptedRecognizer(partial, new MdcCapture({ residence: 'Adams' }).toPage());

    const reading = await new CaptureReader(recognizer).read(image);

    expect(reading.ficha.residence).toBe('Adams');
    expect(recognizer.calls).toEqual([ImagePreparation.HighContrast, ImagePreparation.Original]);
  });

  it('does not read the original image when the first pass read nothing', async () => {
    const game = new PageBuilder().text('Sinner St', 300, 905, 22).build(1920, 1080);
    const recognizer = new ScriptedRecognizer(game, new MdcCapture().toPage());

    const reading = await new CaptureReader(recognizer).read(image);

    expect(recognizer.calls).toEqual([ImagePreparation.HighContrast]);
    expect(reading.missingFields).toHaveLength(9);
  });

  it('leaves what is above the bar out of both page passes', async () => {
    const partial = new MdcCapture({ residence: '' }).toPage();
    const recognizer = new ScriptedRecognizer(partial, new MdcCapture({ residence: 'Adams' }).toPage());

    await new CaptureReader(recognizer).read(image, undefined, 98);

    expect(recognizer.headers).toEqual([98, 98]);
  });

  it('reads lone numbers again next to their label', async () => {
    const withoutNumbers = new MdcCapture({ activeByC: null, bolos: null, arrests: null }).toPage();
    const recognizer = new ScriptedRecognizer(withoutNumbers, OcrPage.empty, [
      'ByC Activos 2',
      'BOLO Relacionados 0',
      'Nº de arrestos 14',
    ]);

    const reading = await new CaptureReader(recognizer).read(image);

    expect(recognizer.calls).toEqual([ImagePreparation.HighContrast, 'composite']);
    expect([reading.ficha.activeByC, reading.ficha.bolos, reading.ficha.arrests]).toEqual([2, 0, 14]);
    expect(reading.isComplete).toBe(true);
    expect(reading.fieldsToReview).toContain(FichaField.Arrests);
  });

  it('code differing between table and caption is flagged', async () => {
    // La primera pasada lee #KQRT en los dos sitios; la relectura de bajo la foto da un cero.
    const recognizer = new ScriptedRecognizer(new MdcCapture().toPage(), OcrPage.empty);
    recognizer.line = (area) => ({ text: underPhoto(area) ? '#K0RT' : '#KQRT', confidence: 95 });

    const reading = await new CaptureReader(recognizer).read(image);

    expect(reading.ficha.code).toBe('#KQRT');
    expect(reading.fieldsToReview).toEqual([FichaField.Code]);
    expect(reading.notes.map((n) => n.message)).toEqual(['El código sale distinto en la tabla (#KQRT) y bajo la foto (#K0RT).']);
    expect(recognizer.lineCalls.map((c) => c.alphabet)).toEqual([codeAlphabet, codeAlphabet]);
    expect(recognizer.lineCalls.map((c) => c.area.height)).toEqual([13 * 1.6, 10 * 1.6].map((h) => expect.closeTo(h)));
  });

  it('a caption that differs is the note the code shows', async () => {
    // La página solo enseña la primera nota de cada campo: no puede quedar detrás del aviso de los números.
    const page = new MdcCapture({ identification: '#K0RT', caption: '#K0RT' }).toPage();
    const recognizer = new ScriptedRecognizer(page, OcrPage.empty);
    recognizer.line = (area) => ({ text: underPhoto(area) ? '#KORT' : '#K0RT', confidence: 95 });

    const reading = await new CaptureReader(recognizer).read(image);

    expect(reading.ficha.code).toBe('#K0RT');
    expect(reading.notes.find((n) => n.field === FichaField.Code)?.message).toBe(codesDiffer('#K0RT', '#KORT'));
  });

  it('agreeing rereads keep the digit warning', async () => {
    const page = new MdcCapture({ identification: '#K0RT', caption: '#K0RT' }).toPage();
    const recognizer = new ScriptedRecognizer(page, OcrPage.empty);
    recognizer.line = () => ({ text: '#K0RT', confidence: 99 });

    const reading = await new CaptureReader(recognizer).read(image);

    expect(reading.ficha.code).toBe('#K0RT');
    expect(reading.notes.map((n) => n.message)).toEqual([codeHasDigits]);
  });

  it('a table reread that differs flags the code', async () => {
    const recognizer = new ScriptedRecognizer(new MdcCapture({ caption: null }).toPage(), OcrPage.empty);
    recognizer.line = () => ({ text: '#K0RT', confidence: 95 });

    const reading = await new CaptureReader(recognizer).read(image);

    expect(reading.ficha.code).toBe('#KQRT');
    expect(recognizer.lineCalls).toHaveLength(1);
    expect(reading.notes).toEqual([new ReadingNote(FichaField.Code, 'Leído en otra pasada; compruébalo.')]);
  });

  it('field check skips fields without a source', async () => {
    // Sin código ni arrestos no hay recuadro que releer; los ByC salen de la composición.
    const page = new MdcCapture({ identification: null, caption: null, activeByC: null, arrests: null }).toPage();
    const recognizer = new ScriptedRecognizer(page, OcrPage.empty, ['ByC Activos 2']);
    recognizer.line = () => ({ text: '3', confidence: 95 });

    const reading = await new CaptureReader(recognizer).read(image);

    const byc = FichaReader.read(page).rowsToRetry.find((r) => r.field === FichaField.ActiveByC)!;
    expect(recognizer.lineCalls).toEqual([{ area: byc.value, alphabet: '0123456789' }]);
    expect(reading.ficha.activeByC).toBe(2);
    expect(reading.notes.filter((n) => n.field === FichaField.ActiveByC)).toHaveLength(1);
    expect(reading.missingFields).toEqual([FichaField.Code, FichaField.Arrests]);
  });
});
