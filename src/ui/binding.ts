import { useSyncExternalStore } from 'react';
import type { MainViewModel } from '../app/viewModels/mainViewModel';
import type { Observable } from '../app/viewModels/observable';

/** Vuelve a pintar el componente cada vez que el modelo avisa de un cambio. */
export function useModel<T extends Observable>(model: T): T {
  useSyncExternalStore(model.subscribe, () => model.version);
  return model;
}

/**
 * Lanza una acción de un modelo desde un botón o un atajo. Los modelos cuentan sus propios
 * fallos; lo que se les escape se cuenta en la barra de estado en vez de perderse en la consola.
 */
export function perform(main: MainViewModel, work: Promise<unknown>): void {
  work.catch((error: unknown) => main.showFailure(error));
}

const keys = new WeakMap<object, number>();
let nextKey = 0;

/** Una key estable para React de un objeto que no tiene identificador propio, como un delito o una prueba. */
export function keyOf(item: object): number {
  let key = keys.get(item);
  if (key === undefined) {
    key = nextKey++;
    keys.set(item, key);
  }

  return key;
}

/** Junta las clases que valen, como classnames. */
export function classes(...names: (string | false | null | undefined)[]): string {
  return names.filter(Boolean).join(' ');
}
