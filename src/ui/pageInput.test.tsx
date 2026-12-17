// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { Workbench } from '../app/testing/workbench';
import type { RoleLineViewModel } from '../app/viewModels/roleLineViewModel';
import { App } from './App';
import { PageDialogs } from './dialogs/pageDialogs';

// jsdom no trae los diálogos modales: basta con que abrir y cerrar pongan y quiten «open».
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    this.removeAttribute('open');
  };
});

afterEach(cleanup);

/** La página con una ficha escrita a mano: con todos los datos, los cuatro mensajes están listos. */
function page(): Workbench {
  const bench = new Workbench();
  const { main } = bench;
  main.name.value = 'Dario Fuentes';
  main.code.value = '#PLMX';
  main.gender.value = 'Masculino';
  main.age.value = '21';
  main.ethnicity.value = 'Caucásica';
  main.residence.value = 'Adams';
  main.activeByC.value = '0';
  main.bolos.value = '0';
  main.arrests.value = '6';
  render(<App main={main} dialogs={new PageDialogs()} />);
  return bench;
}

/** Deja terminar lo que haya lanzado la página (copiar, leer) antes de mirar el resultado. */
async function settle(): Promise<void> {
  await act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));
}

/** Un Ctrl+V como lo manda el navegador, con lo que haya en el portapapeles. */
function paste(target: Element, content: { text?: string; image?: File }): Event {
  const event = new Event('paste', { bubbles: true, cancelable: true });
  const types = [...(content.text !== undefined ? ['text/plain'] : []), ...(content.image ? ['Files'] : [])];
  Object.defineProperty(event, 'clipboardData', {
    value: { types, files: content.image ? [content.image] : [], getData: () => content.text ?? '' },
  });
  target.dispatchEvent(event);
  return event;
}

const image = () => new File(['no es un png'], 'ficha.png', { type: 'image/png' });
const message = (line: RoleLineViewModel) => `${line.command} ${line.text}`;
// La barra de estado de la página: con un documento abierto, el diálogo tiene la suya.
const status = () => document.querySelector<HTMLElement>('.status')!;

describe('los atajos de la página', () => {
  it('dejan en paz los campos de texto: Ctrl+V pega el texto y Espacio escribe', async () => {
    const bench = page();
    const before = bench.main.status;
    const field = screen.getByRole('textbox', { name: 'Nombre' });
    field.focus();

    expect(fireEvent.keyDown(field, { key: 'v', code: 'KeyV', ctrlKey: true })).toBe(true);
    expect(paste(field, { text: 'Marta Ibáñez' }).defaultPrevented).toBe(false);
    expect(fireEvent.keyDown(field, { key: ' ', code: 'Space' })).toBe(true);
    await settle();

    expect(bench.main.status).toBe(before);
    expect(bench.clipboard.text).toBeNull();
    expect(bench.engine.calls).toBe(0);
  });

  it('en un campo, una imagen sin texto se lee como captura, como en escritorio', async () => {
    page();

    const event = paste(screen.getByRole('textbox', { name: 'Nombre' }), { image: image() });
    await settle();

    expect(event.defaultPrevented).toBe(true);
    expect(status().textContent).toBe('Esa imagen no se puede leer. Prueba con una captura en PNG o JPG.');
  });

  it('fuera de los campos, Ctrl+V lee lo que haya en el portapapeles', async () => {
    page();

    const event = paste(document.body, { text: 'hola' });
    await settle();

    expect(event.defaultPrevented).toBe(true);
    expect(status().textContent).toContain('No hay ninguna imagen en el portapapeles.');
  });

  it('Ctrl+1 a Ctrl+4 copian cada uno su mensaje y lo anuncian, también con el teclado numérico', async () => {
    const bench = page();
    const { lines } = bench.main;
    const announced = () => [...document.querySelectorAll('[aria-live]')].map((region) => region.textContent);

    for (const [n, code] of [
      [1, 'Digit1'],
      [2, 'Digit2'],
      [3, 'Numpad3'],
      [4, 'Digit4'],
    ] as const) {
      expect(fireEvent.keyDown(document.body, { key: String(n), code, ctrlKey: true })).toBe(false);
      await settle();
      expect(bench.clipboard.text).toBe(message(lines[n - 1]));
      expect(announced()).toContain(`Mensaje ${n} copiado.`);
    }
  });

  it('Espacio copia el siguiente mensaje y los puntos enseñan por cuál se va', async () => {
    const bench = page();
    const { lines } = bench.main;

    expect(fireEvent.keyDown(document.body, { key: ' ', code: 'Space' })).toBe(false);
    await settle();
    expect(bench.clipboard.text).toBe(message(lines[0]));

    fireEvent.keyDown(document.body, { key: ' ', code: 'Space' });
    await settle();
    expect(bench.clipboard.text).toBe(message(lines[1]));
    expect(screen.getByRole('img', { name: '2 de 4 copiados' })).toBeTruthy();
  });

  it('si el navegador no deja copiar, lo dice en la barra de estado', async () => {
    const bench = page();
    bench.clipboard.busy = true;

    fireEvent.click(screen.getByRole('button', { name: 'Copiar 1' }));
    await settle();

    expect(status().textContent).toBe(
      'El navegador no ha dejado usar el portapapeles. Haz clic en la página y vuelve a copiar, o selecciona el texto y cópialo con Ctrl+C.',
    );
    expect(status().className).toContain('warning');
  });

  it('si el navegador descarga el informe en vez de copiarlo, lo dice', async () => {
    const bench = page();
    bench.clipboard.outcome = 'downloaded';

    expect(fireEvent.keyDown(document.body, { key: '5', code: 'Digit5', ctrlKey: true })).toBe(false);
    await settle();

    expect(status().textContent).toContain('El navegador no ha dejado copiar el informe: lo he descargado en PNG.');
  });
});

describe('con un documento abierto', () => {
  it('lo pegado en la página es la foto del informe y los atajos no copian nada', async () => {
    const bench = page();
    fireEvent.click(screen.getByRole('button', { name: 'Ver informe' }));

    paste(document.body, { image: image() });
    fireEvent.keyDown(document.body, { key: '1', code: 'Digit1', ctrlKey: true });
    await settle();

    expect(status().textContent).toBe('Esa imagen no se puede usar como foto. Prueba con un PNG o un JPG.');
    expect(bench.clipboard.text).toBeNull();
    expect(bench.engine.calls).toBe(0);
  });

  it('lo que se pega en la solicitud se queda en ella y no llega a la página', async () => {
    const bench = page();
    bench.main.isWarrantNeeded = true;
    await settle();
    fireEvent.click(screen.getByRole('button', { name: 'Ver solicitud' }));
    const before = bench.main.status;

    const event = paste(screen.getByRole('button', { name: 'Copiar imagen' }), { image: image() });
    await settle();

    expect(event.defaultPrevented).toBe(false);
    expect(bench.main.status).toBe(before);
    expect(bench.engine.calls).toBe(0);
  });
});

describe('al arrastrar un archivo', () => {
  const file = { types: ['Files'], items: [{ kind: 'file', type: 'image/png' }], files: [] };
  const overlay = () => document.querySelector('.drop-overlay');

  it('el aviso se va al salir, aunque antes se soltara algo en un documento', () => {
    page();
    fireEvent.click(screen.getByRole('button', { name: 'Ver informe' }));
    const dialog = document.querySelector('dialog[open]')!;
    fireEvent.dragEnter(dialog, { dataTransfer: file });
    fireEvent.drop(dialog, { dataTransfer: file });
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }));

    fireEvent.dragEnter(document.body, { dataTransfer: file });
    expect(overlay()).not.toBeNull();
    fireEvent.dragLeave(document.body, { dataTransfer: file });
    expect(overlay()).toBeNull();
  });
});
