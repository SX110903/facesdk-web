import type { RgbaImage } from '../../core/ocr/rgbaImage';
import { Observable } from './observable';

/**
 * La foto del informe: la recortada de la captura o la que se pegue a mano encima, que manda.
 * La de la ficha no sale si la ficha no la carga («Editar ficha»).
 */
export class ReportPhoto extends Observable {
  private fromCapture: RgbaImage | null = null;
  private pasted: RgbaImage | null = null;
  private loaded = true;
  private shown: { image: RgbaImage; url: string } | null = null;

  /** toUrl: la foto como data URL para la hoja. En la página sale de un canvas. */
  constructor(private readonly toUrl: (photo: RgbaImage) => string) {
    super();
  }

  get image(): RgbaImage | null {
    return this.pasted ?? (this.loaded ? this.fromCapture : null);
  }

  /** La foto como data URL, hecha una sola vez por foto. */
  get url(): string | null {
    const image = this.image;
    if (image === null) {
      return null;
    }

    if (this.shown?.image !== image) {
      this.shown = { image, url: this.toUrl(image) };
    }

    return this.shown.url;
  }

  /** La de una captura nueva: la pegada a mano era de la persona anterior. */
  useCapture(photo: RgbaImage | null): void {
    this.set(photo, null, this.loaded);
  }

  paste(photo: RgbaImage): void {
    this.set(this.fromCapture, photo, this.loaded);
  }

  /** Si la ficha carga la foto: sin ella, la recortada sería el «Editar ficha». */
  showCaptured(loaded: boolean): void {
    this.set(this.fromCapture, this.pasted, loaded);
  }

  clear(): void {
    this.set(null, null, true);
  }

  private set(fromCapture: RgbaImage | null, pasted: RgbaImage | null, loaded: boolean): void {
    this.fromCapture = fromCapture;
    this.pasted = pasted;
    this.loaded = loaded;
    this.notify('image');
  }
}
