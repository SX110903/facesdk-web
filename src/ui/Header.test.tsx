// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { DiagnosticReport } from '../app/diagnostics/diagnosticReport';
import { Workbench } from '../app/testing/workbench';
import { App } from './App';
import { PageDialogs } from './dialogs/pageDialogs';
import { settle } from './testing/jsdom';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it('«Informar de un problema» solo abre la página del issue si ha podido copiar el diagnóstico', async () => {
  const bench = new Workbench();
  const open = vi.spyOn(window, 'open').mockReturnValue(null);
  render(<App main={bench.main} dialogs={new PageDialogs()} />);
  const button = screen.getByRole('button', { name: 'Informar de un problema' });

  bench.clipboard.busy = true;
  fireEvent.click(button);
  await settle();
  expect(open).not.toHaveBeenCalled();

  bench.clipboard.busy = false;
  fireEvent.click(button);
  await settle();
  expect(open).toHaveBeenCalledExactlyOnceWith(DiagnosticReport.issueUrl, '_blank', 'noopener,noreferrer');
});
