import { createCanvas, loadImage } from '@napi-rs/canvas';
import { CaptureReader } from '../../core/fichas/captureReader';
import { MdcCapture } from '../../core/fichas/mdcCapture';
import type { Composite } from '../../core/ocr/composite';
import { type Box, OcrPage } from '../../core/ocr/ocrPage';
import { RgbaImage } from '../../core/ocr/rgbaImage';
import type { OcrLine, TextRecognizer } from '../../core/ocr/textRecognizer';
import { CaptureSource, InvalidCaptureException } from '../../ocr/captureSource';
import type { Confirmation } from '../dialogs/confirmation';
import type { Dialogs, SavedFile, SaveTarget } from '../dialogs/dialogs';
import type { ClipboardAccess } from '../platform/clipboard';
import { type CaptureRead, engineUnavailable, type ReadingEngine } from '../platform/readingEngine';
import type { ScreenCapture } from '../platform/screenCapture';
import { type SettingsStorage, SettingsStore } from '../settings/settingsStore';
import { SettingsSession } from '../settings/settingsSession';
import type { ExportableDocument } from '../viewModels/exportableDocument';
import { MainViewModel } from '../viewModels/mainViewModel';
import type { MissingDataViewModel } from '../viewModels/missingDataViewModel';
import { TextDatum } from '../viewModels/textDatum';
import { ChargesDatum } from '../viewModels/chargesDatum';
import type { ChargeSelection } from '../viewModels/chargeSelection';

/** Un portapapeles en memoria: guarda lo último copiado y puede hacer como que el navegador no deja. */
export class FakeClipboard implements ClipboardAccess {
  text: string | null = null;
  image: Blob | null = null;
  imageName: string | null = null;
  busy = false;
  /** Lo que hace el navegador con la imagen: copiarla o, si no deja, descargarla. */
  outcome: 'copied' | 'downloaded' = 'copied';

  async writeText(text: string): Promise<void> {
    this.check();
    this.text = text;
  }

  async writeImage(png: Blob | Promise<Blob>, fileName: string): Promise<'copied' | 'downloaded'> {
    this.check();
    this.image = await png;
    this.imageName = fileName;
    return this.outcome;
  }

  private check(): void {
    if (this.busy) {
      throw new DOMException('Document is not focused.', 'NotAllowedError');
    }
  }
}

/**
 * Hace de quien usa Tai ante sus diálogos: apunta lo que se le pregunta y responde lo que la
 * prueba haya preparado. De entrada lo acepta todo sin rellenar nada y guarda lo que le den.
 */
export class FakeDialogs implements Dialogs {
  readonly asked: MissingDataViewModel[] = [];
  readonly confirmations: Confirmation[] = [];
  /** Lo escrito cada vez que se elige dónde guardar, con el nombre con el que ha quedado. */
  readonly saved: { name: string; blob: Blob }[][] = [];
  fill: (data: MissingDataViewModel) => boolean = () => true;
  answer: (confirmation: Confirmation) => boolean = () => true;
  /** Se le pregunta al elegir dónde guardar. False es cerrar el selector sin guardar. */
  save: (files: readonly SavedFile[]) => boolean = () => true;
  /** La carpeta que se elige para varios archivos. Null es un navegador que los descarga. */
  folder: string | null = null;
  /** El nombre que se escribe en el selector de un archivo suelto. Null deja el propuesto. */
  rename: string | null = null;

  async askMissingData(data: MissingDataViewModel): Promise<boolean> {
    this.asked.push(data);
    return this.fill(data);
  }

  async confirm(confirmation: Confirmation): Promise<boolean> {
    this.confirmations.push(confirmation);
    return this.answer(confirmation);
  }

  async saveFiles(files: readonly SavedFile[]): Promise<SaveTarget | null> {
    if (!this.save(files)) {
      return null;
    }

    const written: { name: string; blob: Blob }[] = [];
    this.saved.push(written);
    const names = files.length === 1 && this.rename !== null ? [this.rename] : files.map((file) => file.name);
    return {
      folder: files.length > 1 ? this.folder : null,
      files: names.map((name) => ({ name, emptied: files.length === 1, write: async (blob) => void written.push({ name, blob }) })),
    };
  }
}

/** Para rellenar en una prueba lo que pide la ventana de datos, como lo haría quien usa Tai. */
export const filling = {
  text: (missing: MissingDataViewModel, label: string): TextDatum =>
    missing.data.find((datum): datum is TextDatum => datum instanceof TextDatum && datum.label === label)!,
  charges: (missing: MissingDataViewModel): ChargeSelection =>
    missing.data.find((datum): datum is ChargesDatum => datum instanceof ChargesDatum)!.charges,
  labels: (missing: MissingDataViewModel): string[] => missing.data.map((datum) => datum.label),
};

/** Lee siempre la ficha simulada, venga la imagen que venga, como el OCR leería esa captura. */
class SampleRecognizer implements TextRecognizer {
  constructor(private readonly page: OcrPage) {}

  async recognize(): Promise<OcrPage> {
    return this.page;
  }

  async recognizeComposite(_image: RgbaImage, composite: Composite): Promise<OcrPage> {
    return new OcrPage([], composite.width, composite.height);
  }

  async recognizeLine(_image: RgbaImage, area: Box): Promise<OcrLine> {
    const { centerX, centerY } = area;
    const inside = this.page.words.filter(
      ({ bounds: b }) => Math.abs(b.centerX - centerX) <= area.width / 2 && Math.abs(b.centerY - centerY) <= area.height / 2,
    );
    return { text: inside.map((w) => w.text).join(' '), confidence: 99 };
  }
}

/** El OCR de la página con la ficha simulada, o uno que no carga. */
export class FakeEngine implements ReadingEngine {
  calls = 0;
  private markStarted = () => {};
  /** Se cumple en cuanto empieza la primera lectura, sin esperar a que se descodifique la captura. */
  readonly started = new Promise<void>((resolve) => (this.markStarted = resolve));
  /** Si se pone, ninguna lectura termina antes que ella: para probar qué pasa con una a medias. */
  gate: Promise<void> | null = null;
  /** Dónde dice que estaba la ficha en la captura. Null es que la captura ya era la ficha. */
  area: Box | null = null;
  private state = 'sin cargar';
  private readonly listeners = new Set<(fraction: number) => void>();

  constructor(private readonly capture: MdcCapture | null) {}

  async read(image: RgbaImage, signal?: AbortSignal): Promise<CaptureRead> {
    this.calls++;
    this.markStarted();
    await this.gate;
    await this.warmUp();
    const reading = await new CaptureReader(new SampleRecognizer(this.capture!.toPage())).read(image, signal);
    return { area: this.area, reading };
  }

  async warmUp(): Promise<void> {
    if (this.capture === null) {
      const error = new Error('El motor de lectura no está disponible en esta instalación.');
      error.name = engineUnavailable;
      this.state = 'no disponible. ' + error.message;
      throw error;
    }

    this.state = 'listo';
  }

  onProgress(listener: (fraction: number) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  progress(fraction: number): void {
    this.listeners.forEach((listener) => listener(fraction));
  }

  status(): string {
    return this.state;
  }
}

/** Los ajustes en memoria, como localStorage. */
export class MemoryStorage implements SettingsStorage {
  readonly items = new Map<string, string>();

  getItem(key: string): string | null {
    return this.items.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.items.set(key, value);
  }
}

/**
 * Una imagen con las medidas de la ficha simulada (1185x433): fondo oscuro del MDC, la franja
 * clara de la cabecera y un rectángulo claro donde va la foto, apoyado sobre el nombre.
 */
export function sampleCapture(photoHeight = 230): RgbaImage {
  const width = 1185;
  const height = 433;
  const photo = { x: 88, y: 360 - photoHeight, right: 88 + 230, bottom: 360 };
  const header = { top: photo.y - 30 - 57, bottom: photo.y - 30 };
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const light = (x >= photo.x && x < photo.right && y >= photo.y && y < photo.bottom) || (y >= header.top && y < header.bottom);
      data.fill(light ? 200 : 30, (y * width + x) * 4, (y * width + x) * 4 + 3);
      data[(y * width + x) * 4 + 3] = 255;
    }
  }

  return new RgbaImage(width, height, data);
}

export function pngOf(image: RgbaImage, name = 'ficha.png'): File {
  const canvas = createCanvas(image.width, image.height);
  const context = canvas.getContext('2d');
  const pixels = context.createImageData(image.width, image.height);
  pixels.data.set(image.data);
  context.putImageData(pixels, 0, 0);
  return new File([new Uint8Array(canvas.toBuffer('image/png'))], name, { type: 'image/png' });
}

/** Como decodeImage, con el canvas de Node en vez del del navegador. */
export async function decodePng(blob: Blob): Promise<RgbaImage> {
  await CaptureSource.check(blob);
  let image: Awaited<ReturnType<typeof loadImage>>;
  try {
    image = await loadImage(Buffer.from(await blob.arrayBuffer()));
  } catch (error) {
    throw new InvalidCaptureException(CaptureSource.unreadable, { cause: error });
  }

  const canvas = createCanvas(image.width, image.height);
  const context = canvas.getContext('2d');
  context.drawImage(image, 0, 0);
  return new RgbaImage(image.width, image.height, new Uint8ClampedArray(context.getImageData(0, 0, image.width, image.height).data));
}

// Para las pruebas que copian o guardan un documento sin mirar la imagen: basta un PNG pequeño.
const tinyPng = pngOf(new RgbaImage(8, 8, new Uint8ClampedArray(8 * 8 * 4).fill(255)), 'hoja.png');

export interface WorkbenchOptions {
  readonly capture?: MdcCapture | null;
  readonly screen?: ScreenCapture | null;
  readonly storage?: MemoryStorage;
}

/** Todo lo que necesita el modelo de la página para una prueba, en memoria. */
export class Workbench {
  readonly storage: MemoryStorage;
  readonly store: SettingsStore;
  readonly settings: SettingsSession;
  readonly clipboard = new FakeClipboard();
  readonly dialogs = new FakeDialogs();
  readonly engine: FakeEngine;
  readonly main: MainViewModel;
  /** Cómo se dibuja cada documento; de entrada, un PNG pequeño. */
  render: (document: ExportableDocument) => Promise<Blob> = async () => tinyPng;

  constructor({ capture = new MdcCapture(), screen = null, storage = new MemoryStorage() }: WorkbenchOptions = {}) {
    this.storage = storage;
    this.store = new SettingsStore(storage);
    this.settings = new SettingsSession(this.store);
    this.engine = new FakeEngine(capture);
    this.main = new MainViewModel({
      engine: this.engine,
      settings: this.settings,
      clipboard: this.clipboard,
      dialogs: this.dialogs,
      screen,
      decode: decodePng,
      render: (document) => this.render(document),
      photoUrl: (photo) => `data:image/png;foto-${photo.width}x${photo.height}`,
    });
  }

  static withCapture(capture = new MdcCapture()): Workbench {
    return new Workbench({ capture });
  }

  /** Como una página donde el OCR no carga. */
  static withoutEngine(): Workbench {
    return new Workbench({ capture: null });
  }

  get report() {
    return this.main.report;
  }

  get warrant() {
    return this.main.warrant;
  }

  async readSampleAsync(photoHeight = 230): Promise<void> {
    await this.main.loadFileAsync(pngOf(sampleCapture(photoHeight)));
  }
}
