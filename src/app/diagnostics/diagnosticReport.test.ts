import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FakeEngine } from '../testing/workbench';
import { DiagnosticReport } from './diagnosticReport';

describe('DiagnosticReport', () => {
  it('has the version of the package', () => {
    const pkg = JSON.parse(readFileSync(new URL('../../../package.json', import.meta.url), 'utf8')) as { version: string };

    expect(DiagnosticReport.version).toBe(pkg.version);
    expect(DiagnosticReport.version).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it('the issue link opens the error form with the title and the version filled in', () => {
    const url = new URL(DiagnosticReport.issueUrl);

    expect(url.origin + url.pathname).toBe('https://github.com/SX110903/facesdk-web/issues/new');
    expect(url.searchParams.get('template')).toBe('error.yml');
    expect(url.searchParams.get('title')).toBe('Problema con Tai web ' + DiagnosticReport.version);
    expect(url.searchParams.get('version')).toBe(DiagnosticReport.version);
  });

  it('the summary has the environment and the engine state only', () => {
    const summary = DiagnosticReport.summary(new FakeEngine(null), 'Leída en 0,4 s.');

    const lines = summary.split('\n').map((line) => line.trim()).filter((line) => line.length > 0);
    expect(lines[0]).toBe('Tai web ' + DiagnosticReport.version);
    expect(lines[1]).toMatch(/^Navegador: /);
    expect(lines[2]).toMatch(/^Aislamiento entre orígenes: (sí|no)$/);
    expect(lines[3]).toBe('Motor de lectura: sin cargar');
    expect(lines[4]).toBe('Último estado: Leída en 0,4 s.');
    expect(lines).toHaveLength(5);
  });

  it('leaves out of the last status whatever names the person', () => {
    const summary = DiagnosticReport.summary(new FakeEngine(null), 'PDF guardado: Informe TI Iker Soto #KQRT.pdf', [
      'Iker Soto',
      '#KQRT',
      'Iker',
      'Soto',
      'Iker Soto #KQRT',
      '',
    ]);

    expect(summary).toContain('Último estado: PDF guardado: Informe TI ….pdf');
    expect(summary).not.toContain('Iker');
    expect(summary).not.toContain('KQRT');
  });
});
