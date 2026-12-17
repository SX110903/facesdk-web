// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, expect, it } from 'vitest';
import { Workbench } from '../app/testing/workbench';
import { loadExportLibraries } from '../documents/exportPdf';
import { App } from './App';
import { PageDialogs } from './dialogs/pageDialogs';
import { fakeMissingBrowserParts } from './testing/jsdom';

// Con qué se dibujan los documentos se carga antes, como en la página al abrirla.
beforeAll(async () => {
  fakeMissingBrowserParts();
  await loadExportLibraries();
});

afterEach(cleanup);

// Los botones que sacan el informe, en su tarjeta, en la de la solicitud y en «Ver informe».
const exporting = /^(Copiar informe|Copiar imagen|Guardar PDF|Guardar PNG|Guardar los dos PDF)/;
// El aria-disabled de cada uno, o true si lleva disabled.
const states = () =>
  screen.getAllByRole<HTMLButtonElement>('button', { name: exporting }).map((button) => button.disabled || button.getAttribute('aria-disabled'));

// En el navegador, un botón con disabled pierde el foco, y quien guarda con el teclado vuelve al
// principio de la página. Mientras sale el documento, sus botones se apagan sin soltarlo.
it('mientras se guarda el informe, sus botones llevan aria-disabled y no disabled, y pulsarlos otra vez no empieza nada', async () => {
  const bench = new Workbench();
  await bench.readSampleAsync();
  bench.report.agent = 'Ana Ruiz [1234]';
  bench.report.requester = 'Luis Vega';
  bench.report.ticket = '4821';
  bench.report.match = '97';
  bench.main.isWarrantNeeded = true;
  const draw = bench.render;
  let drawn = 0;
  let finish = () => {};
  bench.render = (document) => {
    drawn++;
    return new Promise((resolve) => (finish = () => resolve(draw(document))));
  };
  render(<App main={bench.main} dialogs={new PageDialogs()} />);
  fireEvent.click(screen.getByRole('button', { name: /^Ver informe/ }));
  const save = within(document.querySelector<HTMLElement>('dialog[open]')!).getByRole('button', { name: /^Guardar PDF/ });

  save.focus();
  fireEvent.click(save);
  await waitFor(() => expect(drawn).toBe(1));

  expect(states()).toEqual(Array(7).fill('true'));
  expect(screen.getByRole<HTMLButtonElement>('button', { name: /^Copiar solicitud/ }).getAttribute('aria-disabled')).toBe('false');
  screen.getAllByRole('button', { name: exporting }).forEach((button) => fireEvent.click(button));

  await act(async () => finish());
  await waitFor(() => expect(bench.report.feedback).toMatch(/^PDF guardado/));
  expect(states()).toEqual(Array(7).fill('false'));
  expect(drawn).toBe(1);
  expect(bench.dialogs.saved).toHaveLength(1);
  expect(bench.clipboard.image).toBeNull();
});
