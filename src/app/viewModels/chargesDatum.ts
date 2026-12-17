import { ChargeSelection } from './chargeSelection';
import { MissingDatum } from './missingDatum';

/**
 * Los delitos de la solicitud, que se eligen con el buscador del Código Penal sin salir del
 * diálogo que los pide. Se trabaja sobre una copia hasta que el usuario acepta.
 */
export class ChargesDatum extends MissingDatum {
  readonly charges = new ChargeSelection();

  constructor(
    label: string,
    private readonly target: ChargeSelection,
  ) {
    super(label);
    this.charges.copyFrom(target);
    this.charges.changed.add(() => this.notify('isFilled'));
  }

  get isFilled(): boolean {
    return this.charges.hasAny;
  }

  apply(): void {
    this.target.copyFrom(this.charges);
  }
}
