// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { pngOf, sampleCapture, Workbench, type WorkbenchOptions } from '../app/testing/workbench';
import type { RoleLineViewModel } from '../app/viewModels/roleLineViewModel';
import { MdcCapture } from '../core/fichas/mdcCapture';
import { App } from './App';
import { PageDialogs } from './dialogs/pageDialogs';
import { fakeMissingBrowserParts, settle } from './testing/jsdom';

beforeAll(fakeMissingBrowserParts);

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

/** La página con una ficha escrita a mano: con todos los datos, los cuatro mensajes están listos. */
function page(options?: WorkbenchOptions): Workbench {
  const bench = new Workbench(options);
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

/** Un clic con el ratón: el navegador avisa del puntero, da el foco al control y lo pulsa. */
function clickWithMouse(control: HTMLElement): void {
  fireEvent.pointerDown(control);
  control.focus();
  fireEvent.click(control, { detail: 1 });
}

/** Llegar a un control con el tabulador: la tecla llega antes de que se mueva el foco. */
function tabTo(control: HTMLElement): void {
  fireEvent.keyDown(document.activeElement!, { key: 'Tab', code: 'Tab' });
  control.focus();
}

/** Espacio donde esté el foco. Devuelve si el navegador haría lo de siempre, es decir, si Tai no la ha tomado. */
const space = () => fireEvent.keyDown(document.activeElement!, { key: ' ', code: 'Space' });

const image = () => new File(['no es un png'], 'ficha.png', { type: 'image/png' });
const message = (line: RoleLineViewModel) => `${line.command} ${line.text}`;
// La barra de estado de la página: con un documento abierto, el diálogo tiene la suya.
const status = () => document.querySelector<HTMLElement>('.status')!;
const messages = () => screen.getByRole('region', { name: 'Mensajes para el chat' });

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

  it('Ctrl+6 copia la solicitud de Búsqueda y Captura; sin ella, dice cómo prepararla', async () => {
    const bench = page();
    const copy = vi.spyOn(bench.main.warrant.copyCommand, 'execute').mockResolvedValue(undefined);

    expect(fireEvent.keyDown(document.body, { key: '6', code: 'Digit6', ctrlKey: true })).toBe(false);
    await settle();
    expect(copy).not.toHaveBeenCalled();
    expect(status().textContent).toBe('Para copiar la solicitud, marca antes «Es para una Búsqueda y Captura».');

    act(() => {
      bench.main.isWarrantNeeded = true;
    });
    fireEvent.keyDown(document.body, { key: '6', code: 'Numpad6', ctrlKey: true });
    await settle();
    expect(copy).toHaveBeenCalledTimes(1);
  });

  it('Ctrl+S guarda el PDF del informe o, con Búsqueda y Captura, los dos, y no la página', async () => {
    const bench = page();
    const report = vi.spyOn(bench.main.report, 'savePdfAsync').mockResolvedValue(true);
    const both = vi.spyOn(bench.main.saveBothCommand, 'execute').mockResolvedValue(undefined);

    expect(fireEvent.keyDown(document.body, { key: 's', code: 'KeyS', ctrlKey: true })).toBe(false);
    await settle();
    expect(report).toHaveBeenCalledTimes(1);

    act(() => {
      bench.main.isWarrantNeeded = true;
    });
    // Mantenida se repite: guarda una sola vez.
    fireEvent.keyDown(document.body, { key: 'S', code: 'KeyS', ctrlKey: true });
    fireEvent.keyDown(document.body, { key: 'S', code: 'KeyS', ctrlKey: true, repeat: true });
    await settle();
    expect(both).toHaveBeenCalledTimes(1);
    expect(report).toHaveBeenCalledTimes(1);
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

  it('sin Bloq Num, Ctrl con el teclado numérico mueve el cursor del campo y no copia', async () => {
    const bench = page();
    const field = screen.getByRole('textbox', { name: 'Residencia' });
    field.focus();

    expect(fireEvent.keyDown(field, { key: 'ArrowLeft', code: 'Numpad4', ctrlKey: true })).toBe(true);
    expect(fireEvent.keyDown(field, { key: 'End', code: 'Numpad1', ctrlKey: true })).toBe(true);
    await settle();
    expect(bench.clipboard.text).toBeNull();

    // Las cifras de arriba valen por la tecla y no por lo que escriben: en AZERTY, Ctrl+1 da «&».
    expect(fireEvent.keyDown(field, { key: '&', code: 'Digit1', ctrlKey: true })).toBe(false);
    await settle();
    expect(bench.clipboard.text).toBe(message(bench.main.lines[0]));
  });
});

describe('Espacio con el foco en un control', () => {
  it('tras un clic copia el siguiente mensaje en vez de volver a pulsar el control', async () => {
    const bench = page({ screen: { grab: async () => null } });
    const { lines } = bench.main;
    const controls = [
      screen.getByRole('button', { name: 'Capturar el juego' }),
      screen.getByRole('button', { name: 'Abrir…' }),
      screen.getByRole('checkbox', { name: 'La ficha no carga la foto' }),
    ];

    for (const [i, control] of controls.entries()) {
      clickWithMouse(control);
      await settle();

      expect(space()).toBe(false);
      await settle();
      expect(document.activeElement).toBe(control);
      expect(bench.clipboard.text).toBe(message(lines[i]));
    }

    expect(bench.main.photoMissing).toBe(true);
  });

  it('al volver del juego, el botón pulsado con el ratón tampoco se queda con Espacio', async () => {
    const bench = page({ screen: { grab: async () => null } });
    const capture = screen.getByRole('button', { name: 'Capturar el juego' });
    clickWithMouse(capture);
    space();
    await settle();

    // Al irse a otra ventana el botón pierde el foco y, al volver, el navegador se lo devuelve.
    capture.blur();
    capture.focus();

    expect(space()).toBe(false);
    await settle();
    expect(bench.clipboard.text).toBe(message(bench.main.lines[1]));
  });

  it('tras un clic, Espacio sigue siendo de Tai aunque no quede nada que copiar: si no, volvería a pulsar el control', async () => {
    const bench = new Workbench({ screen: { grab: async () => pngOf(sampleCapture()) } });
    let open = () => {};
    bench.engine.gate = new Promise((resolve) => (open = resolve));
    render(<App main={bench.main} dialogs={new PageDialogs()} />);

    // Mientras se lee la primera captura todavía no hay ningún mensaje.
    clickWithMouse(screen.getByRole('button', { name: 'Capturar el juego' }));
    await waitFor(() => expect(bench.main.isReading).toBe(true));
    expect(space()).toBe(false);

    open();
    await waitFor(() => expect(bench.main.isReading).toBe(false));
    for (const line of bench.main.lines) {
      space();
      await settle();
      expect(bench.clipboard.text).toBe(message(line));
    }

    // Con los cuatro copiados, tampoco, ni manteniéndola pulsada: el navegador pulsa el control al soltarla.
    expect(space()).toBe(false);
    expect(fireEvent.keyDown(document.activeElement!, { key: ' ', code: 'Space', repeat: true })).toBe(false);
  });

  it('tras copiar uno con el ratón, Espacio copia los que faltan y luego no vuelve a copiar ese', async () => {
    const bench = page();
    const { lines } = bench.main;
    clickWithMouse(screen.getByRole('button', { name: 'Copiar 2' }));
    await settle();

    for (const n of [1, 3, 4]) {
      space();
      await settle();
      expect(bench.clipboard.text).toBe(message(lines[n - 1]));
    }

    expect(space()).toBe(false);
  });

  it('en un control al que se llega con el teclado, Espacio lo pulsa como siempre', async () => {
    const bench = page({ screen: { grab: async () => null } });
    clickWithMouse(screen.getByRole('button', { name: 'Abrir…' }));
    tabTo(screen.getByRole('button', { name: 'Capturar el juego' }));

    expect(space()).toBe(true);
    await settle();
    expect(bench.clipboard.text).toBeNull();
  });
});

describe('«Copiar siguiente»', () => {
  it('sin ficha está apagado, el único botón que destaca es el de capturar y Espacio no copia', async () => {
    const bench = new Workbench({ screen: { grab: async () => null } });
    render(<App main={bench.main} dialogs={new PageDialogs()} />);
    const capture = screen.getByRole('button', { name: 'Capturar el juego' });

    expect(within(messages()).getByRole('button', { name: /Copiar siguiente/ }).getAttribute('aria-disabled')).toBe('true');
    expect([...document.querySelectorAll('.primary')]).toEqual([capture]);
    expect(space()).toBe(true);
    await settle();
    expect(bench.clipboard.text).toBeNull();

    // Tampoco destaca «Guardar los dos PDF…» si es para una busca y captura: aún no hay de quién.
    fireEvent.click(screen.getByRole('checkbox', { name: 'Es para una Búsqueda y Captura' }));
    await settle();
    expect([...document.querySelectorAll('.primary')]).toEqual([capture]);
  });

  it('si al siguiente le falta un dato, su botón no destaca y «Copiar siguiente» dice qué falta', async () => {
    const bench = Workbench.withCapture(new MdcCapture({ gender: '' }));
    render(<App main={bench.main} dialogs={new PageDialogs()} />);
    await act(() => bench.readSampleAsync());
    const next = within(messages()).getByRole<HTMLButtonElement>('button', { name: /Copiar siguiente/ });

    expect(screen.getByRole('button', { name: 'Copiar 1' }).getAttribute('aria-disabled')).toBe('true');
    expect(within(messages()).getAllByRole('button').filter((button) => button.classList.contains('primary'))).toEqual([next]);

    fireEvent.click(next);
    await settle();
    expect(status().textContent).toBe('Falta el género.');
    expect(bench.clipboard.text).toBeNull();
  });

  it('mientras se lee otra captura no se copia nada: los mensajes aún son de la ficha anterior', async () => {
    const bench = Workbench.withCapture();
    render(<App main={bench.main} dialogs={new PageDialogs()} />);
    await act(() => bench.readSampleAsync());
    let open = () => {};
    bench.engine.gate = new Promise((resolve) => (open = resolve));
    const reading = bench.readSampleAsync(300);
    await waitFor(() => expect(bench.main.isReading).toBe(true));

    const buttons = within(messages()).getAllByRole('button');
    expect(buttons.map((button) => button.getAttribute('aria-disabled'))).toEqual(buttons.map(() => 'true'));
    // Apagados, ninguno destaca.
    expect(buttons.filter((button) => button.classList.contains('primary'))).toEqual([]);
    expect(space()).toBe(false);
    expect(fireEvent.keyDown(document.body, { key: '1', code: 'Digit1', ctrlKey: true })).toBe(false);
    await settle();
    expect(bench.clipboard.text).toBeNull();

    open();
    await act(() => reading);
    expect(within(messages()).getByRole('button', { name: /Copiar siguiente/ }).getAttribute('aria-disabled')).toBe('false');
  });

  it('tras leer una ficha, su fila se trae a la vista', async () => {
    const scroll = vi.spyOn(Element.prototype, 'scrollIntoView');
    const bench = Workbench.withCapture();
    render(<App main={bench.main} dialogs={new PageDialogs()} />);

    await act(() => bench.readSampleAsync());

    const row = within(messages()).getByRole('button', { name: /Copiar siguiente/ }).parentElement;
    expect(scroll.mock.contexts).toEqual([row]);
    expect(scroll).toHaveBeenCalledWith({ block: 'nearest' });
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
