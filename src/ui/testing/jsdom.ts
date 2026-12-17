import { act } from '@testing-library/react';

/**
 * Lo que jsdom no trae y la página usa: los diálogos modales, que basta con que pongan y quiten
 * «open», las direcciones de las imágenes, y desplazarse, que aquí no hace nada.
 */
export function fakeMissingBrowserParts(): void {
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    this.removeAttribute('open');
  };
  URL.createObjectURL = () => 'blob:captura';
  URL.revokeObjectURL = () => {};
  Element.prototype.scrollIntoView = () => {};
}

/** Deja terminar lo que haya lanzado la página (copiar, leer) antes de mirar el resultado. */
export async function settle(): Promise<void> {
  await act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));
}
