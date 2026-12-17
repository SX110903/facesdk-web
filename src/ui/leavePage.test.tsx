// @vitest-environment jsdom
import { act, fireEvent, screen } from '@testing-library/react';
import { beforeAll, expect, it, vi } from 'vitest';

// La página tal como arranca, con su modelo, pero sin cargar el OCR: aquí no se lee ninguna captura.
vi.mock('../ocr/engine', () => ({
  readCapture: () => new Promise(() => {}),
  warmUpEngine: async () => {},
  onEngineProgress: () => () => {},
  engineStatus: () => 'listo',
}));

beforeAll(async () => {
  document.body.innerHTML = '<div id="root"></div>';
  await act(() => import('../main'));
});

/** Lo que manda el navegador al cerrar o recargar la pestaña. Devuelve si pregunta antes de irse. */
function leave(): boolean {
  const event = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
}

it('al cerrar o recargar la pestaña pregunta antes, solo si hay algo escrito que no ha salido de Tai', () => {
  expect(leave()).toBe(false);

  fireEvent.change(screen.getByRole('textbox', { name: 'Nombre' }), { target: { value: 'Dario Fuentes' } });

  expect(leave()).toBe(true);
});
