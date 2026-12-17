import type { FichaField } from '../../core/fichas/ficha';
import type { FichaReading } from '../../core/fichas/fichaReading';
import type { Box } from '../../core/ocr/ocrPage';
import type { RgbaImage } from '../../core/ocr/rgbaImage';
import { CaptureSource, InvalidCaptureException } from '../../ocr/captureSource';
import { cropImage } from '../../ocr/decode';
import { engineUnavailable, type ReadingEngine } from '../platform/readingEngine';
import { noFrame, type ScreenCapture, wholeScreen } from '../platform/screenCapture';
import { DelegateCommand } from './delegateCommand';
import { messageOf } from './exportableDocument';
import { onCapture } from './fichaForm';
import { Observable } from './observable';
import { type ShowStatus, StatusKind } from './statusKind';

/** Lo que hace falta para recibir una captura y leerla. */
export interface InputServices {
  readonly engine: ReadingEngine;
  readonly screen: ScreenCapture | null;
  readonly decode: (image: Blob) => Promise<RgbaImage>;
}

/** Una lectura terminada: lo leído, dónde estaba la ficha en la captura y la ficha recortada. */
export interface FichaCapture {
  readonly reading: FichaReading;
  readonly area: Box | null;
  readonly ficha: RgbaImage;
  readonly elapsedMs: number;
}

/** Cómo llega la captura y se lee: pegarla, abrirla o capturar la pantalla, y el OCR. */
export class CaptureInput extends Observable {
  readonly pasteCommand = new DelegateCommand<Blob | null>((image) => this.pasteAsync(image), () => !this.isReading);
  readonly engineCheck: Promise<void>;

  private readonly state = {
    preview: null as Blob | null,
    capture: null as RgbaImage | null,
    sources: new Map() as ReadonlyMap<FichaField, Box>,
    ocrProgress: null as number | null,
    isReading: false,
  };
  private currentRead: AbortController | null = null;

  constructor(
    private readonly services: InputServices,
    private readonly showStatus: ShowStatus,
    private readonly onRead: (read: FichaCapture) => void,
  ) {
    super();
    services.engine.onProgress((fraction) => this.change(this.state, 'ocrProgress', fraction));
    this.engineCheck = this.checkEngineAsync();
  }

  get canCaptureScreen(): boolean {
    return this.services.screen !== null;
  }

  get preview(): Blob | null {
    return this.state.preview;
  }

  get capture(): RgbaImage | null {
    return this.state.capture;
  }

  get sources(): ReadonlyMap<FichaField, Box> {
    return this.state.sources;
  }

  get ocrProgress(): number | null {
    return this.state.ocrProgress;
  }

  get isReading(): boolean {
    return this.state.isReading;
  }

  async loadFileAsync(file: File): Promise<void> {
    await this.readAsync(async () => {
      await CaptureSource.checkFile(file);
      return file;
    });
  }

  async pasteAsync(image: Blob | null): Promise<void> {
    await this.readAsync(async () => {
      if (image === null) {
        throw new InvalidCaptureException(
          this.canCaptureScreen
            ? 'No hay ninguna imagen en el portapapeles. Copia la captura de la ficha o usa «Capturar el juego».'
            : 'No hay ninguna imagen en el portapapeles. Copia la captura de la ficha y vuelve a pegar.',
        );
      }

      return image;
    });
  }

  async captureScreenAsync(): Promise<void> {
    if (this.services.screen === null) {
      return;
    }

    let image: Blob | null;
    try {
      image = await this.services.screen.grab();
    } catch (error) {
      this.showStatus(...screenFailure(error));
      return;
    }

    if (image !== null) {
      await this.readAsync(async () => image);
    }
  }

  /** Para el documento siguiente: sin captura y sin lectura en curso. */
  clear(): void {
    this.currentRead?.abort();
    this.currentRead = null;
    this.setReading(false);
    this.change(this.state, 'preview', null);
    this.change(this.state, 'capture', null);
    this.change(this.state, 'sources', new Map());
  }

  private async checkEngineAsync(): Promise<void> {
    try {
      await this.services.engine.warmUp();
    } catch (error) {
      this.showStatus(messageOf(error), StatusKind.Error);
    } finally {
      this.change(this.state, 'ocrProgress', null);
    }
  }

  private async readAsync(load: () => Promise<Blob>): Promise<void> {
    // Se carga antes de cancelar la lectura en curso: si esta imagen no vale, aquella sigue.
    const loaded = await this.loadAsync(load);
    if (loaded === null) {
      return;
    }

    this.currentRead?.abort();
    const read = new AbortController();
    this.currentRead = read;
    // Los recuadros eran de la captura anterior: sobre esta no se marca nada hasta leerla.
    this.change(this.state, 'sources', new Map());
    this.change(this.state, 'preview', loaded.preview);
    this.setReading(true);
    this.showStatus('Leyendo la ficha…', StatusKind.Info);

    const started = performance.now();
    try {
      const { area, reading } = await this.services.engine.read(loaded.image, read.signal);
      if (this.currentRead === read) {
        const elapsedMs = performance.now() - started;
        // Los píxeles cambian a la vez que los recuadros: cada campo se amplía de la captura de la que salió.
        this.change(this.state, 'capture', loaded.image);
        this.change(this.state, 'sources', new Map([...reading.sources].map(([field, box]) => [field, onCapture(box, area)])));
        // La foto se busca en la ficha recortada: fuera de ella no hay nada que confundir con la foto.
        const ficha = area === null ? loaded.image : cropImage(loaded.image, area);
        this.onRead({ reading, area, ficha, elapsedMs });
      }
    } catch (error) {
      if (this.currentRead === read) {
        const engineDown = error instanceof Error && error.name === engineUnavailable;
        this.showStatus((engineDown ? '' : 'No he podido leer la captura: ') + messageOf(error), StatusKind.Error);
      }
    } finally {
      // Ninguna lectura acaba antes que la descarga del OCR: ya no queda nada por bajar, aunque esta se haya dejado.
      this.change(this.state, 'ocrProgress', null);
      if (this.currentRead === read) {
        this.currentRead = null;
        this.setReading(false);
      }
    }
  }

  private async loadAsync(load: () => Promise<Blob>): Promise<{ preview: Blob; image: RgbaImage } | null> {
    try {
      const preview = await load();
      return { preview, image: await this.services.decode(preview) };
    } catch (error) {
      this.showStatus(
        error instanceof InvalidCaptureException ? error.message : 'No he podido abrir esa imagen. Prueba con una captura en PNG o JPG.',
        StatusKind.Error,
      );
      return null;
    }
  }

  private setReading(value: boolean): void {
    if (this.change(this.state, 'isReading', value)) {
      this.pasteCommand.raiseCanExecuteChanged();
    }
  }
}

// Cuando se sabe por qué no hay captura, se dice qué hacer; si no, queda el recorte de Windows.
function screenFailure(error: unknown): [string, StatusKind] {
  switch (error instanceof Error ? error.name : '') {
    case wholeScreen:
      return [
        'Has elegido la pantalla entera, y en ella sale Tai y no el juego. Elige la ventana del juego o usa Win+Mayús+S y luego Ctrl+V.',
        StatusKind.Warning,
      ];
    case noFrame:
      return [
        'No ha llegado ninguna imagen del juego. A pantalla completa no la manda mientras estás en el navegador: ponlo en modo ventana o sin bordes, o usa Win+Mayús+S y luego Ctrl+V.',
        StatusKind.Error,
      ];
    default:
      return ['No he podido capturar la pantalla. Usa Win+Mayús+S y luego Ctrl+V.', StatusKind.Error];
  }
}
