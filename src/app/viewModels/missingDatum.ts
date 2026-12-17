import { Observable } from './observable';

/**
 * Un dato que un documento necesita y no tiene. Se pide antes de generarlo y lo que se ponga no
 * pasa al documento ni a la ficha hasta que el usuario acepta, por si lo deja para luego.
 */
export abstract class MissingDatum extends Observable {
  constructor(readonly label: string) {
    super();
  }

  abstract get isFilled(): boolean;

  abstract apply(): void;
}
