import type { MissingDatum } from './missingDatum';
import { Observable } from './observable';

// Lo que cambia según se vaya a generar el informe, la solicitud o los dos.
interface Subject {
  readonly windowTitle: string;
  readonly lacking: string;
  readonly product: string;
}

/** El diálogo que pide lo que le falta a lo que se va a generar: todo junto y una sola vez. */
export class MissingDataViewModel extends Observable {
  private constructor(
    readonly data: readonly MissingDatum[],
    private readonly subject: Subject,
  ) {
    super();
    for (const datum of data) {
      datum.subscribe((property) => {
        if (property === 'isFilled') {
          this.notify('isComplete');
        }
      });
    }
  }

  static forReport(data: readonly MissingDatum[]): MissingDataViewModel {
    return new MissingDataViewModel(data, { windowTitle: 'Datos del informe', lacking: 'Al informe le', product: 'el informe' });
  }

  static forWarrant(data: readonly MissingDatum[]): MissingDataViewModel {
    return new MissingDataViewModel(data, { windowTitle: 'Datos de la solicitud', lacking: 'A la solicitud le', product: 'la solicitud' });
  }

  static forBoth(data: readonly MissingDatum[]): MissingDataViewModel {
    return new MissingDataViewModel(data, {
      windowTitle: 'Datos de los documentos',
      lacking: 'A los documentos les',
      product: 'los dos documentos',
    });
  }

  get windowTitle(): string {
    return this.subject.windowTitle;
  }

  get title(): string {
    return this.data.length === 1 ? `${this.subject.lacking} falta un dato` : `${this.subject.lacking} faltan ${this.data.length} datos`;
  }

  get subtitle(): string {
    return `${this.data.length === 1 ? 'Rellénalo' : 'Rellénalos'} y genero ${this.subject.product}. Lo demás ya está puesto.`;
  }

  /** Lo que dice el botón de aceptar: «Generar el informe». */
  get accept(): string {
    return 'Generar ' + this.subject.product;
  }

  get isComplete(): boolean {
    return this.data.every((datum) => datum.isFilled);
  }

  apply(): void {
    for (const datum of this.data) {
      datum.apply();
    }
  }
}
