import { describe, expect, it } from 'vitest';
import { TiReport } from '../../core/informes/tiReport';
import { Workbench } from '../testing/workbench';

/** La casilla «Es para una Búsqueda y Captura» y lo que cambia en el informe al marcarla. */
describe('Warrant needed', () => {
  it('the box starts unchecked and announces its changes', async () => {
    const bench = Workbench.withCapture();
    await bench.readSampleAsync();
    const main = bench.main;
    const announced: string[] = [];
    main.subscribe((property) => announced.push(property));
    expect(main.isWarrantNeeded).toBe(false);
    expect(main.saveBothIsPrimary).toBe(false);

    main.isWarrantNeeded = true;

    expect(announced).toContain('isWarrantNeeded');
    expect(announced).toContain('saveBothIsPrimary');
    expect(announced).toContain('reportIsPrimary');
    expect(main.saveBothIsPrimary).toBe(true);
    expect(main.reportIsPrimary).toBe(false);
    expect(main.newDocumentCommand.canExecute()).toBe(true);
  });

  it('the box is of each case and a new document unchecks it', async () => {
    const bench = Workbench.withCapture();
    bench.main.isWarrantNeeded = true;

    await bench.main.startOverAsync();

    expect(bench.main.isWarrantNeeded).toBe(false);
    expect(bench.dialogs.confirmations).toEqual([]);
  });

  it('another capture keeps the box checked', async () => {
    const bench = Workbench.withCapture();
    await bench.readSampleAsync();
    bench.main.isWarrantNeeded = true;

    await bench.readSampleAsync();

    expect(bench.main.isWarrantNeeded).toBe(true);
  });

  it('with the box checked the report cites the case as related investigation', () => {
    const bench = Workbench.withCapture();
    const announced: string[] = [];
    bench.report.subscribe((property) => announced.push(property));
    expect(bench.report.relatedInvestigation).toBe(TiReport.relatedInvestigation);

    bench.main.isWarrantNeeded = true;
    bench.warrant.caseNumber = ' SADJ-2026-0101 ';

    expect(bench.report.relatedInvestigation).toBe('SADJ-2026-0101');
    expect(announced).toContain('relatedInvestigation');

    bench.warrant.caseNumber = 'SADJ-2026-0102';
    expect(bench.report.relatedInvestigation).toBe('SADJ-2026-0102');

    bench.warrant.caseNumber = '';
    expect(bench.report.relatedInvestigation).toBe(TiReport.relatedInvestigation);
  });

  it('a case written before checking the box is cited when it is checked', () => {
    const bench = Workbench.withCapture();
    bench.warrant.caseNumber = 'SADJ-2026-0101';
    expect(bench.report.relatedInvestigation).toBe(TiReport.relatedInvestigation);

    bench.main.isWarrantNeeded = true;
    expect(bench.report.relatedInvestigation).toBe('SADJ-2026-0101');

    bench.main.isWarrantNeeded = false;
    expect(bench.report.relatedInvestigation).toBe(TiReport.relatedInvestigation);
  });

  it('a related investigation written by hand is respected', async () => {
    const bench = Workbench.withCapture();
    bench.report.relatedInvestigation = 'Operación Alba';

    bench.main.isWarrantNeeded = true;
    bench.warrant.caseNumber = 'SADJ-2026-0101';
    expect(bench.report.relatedInvestigation).toBe('Operación Alba');

    bench.main.isWarrantNeeded = false;
    expect(bench.report.relatedInvestigation).toBe('Operación Alba');

    await bench.main.startOverAsync();
    expect(bench.report.relatedInvestigation).toBe(TiReport.relatedInvestigation);

    bench.main.isWarrantNeeded = true;
    bench.warrant.caseNumber = 'SADJ-2026-0102';
    expect(bench.report.relatedInvestigation).toBe('SADJ-2026-0102');
  });

  it('following the case is not something typed in the report', async () => {
    const bench = Workbench.withCapture();
    bench.main.isWarrantNeeded = true;
    bench.warrant.caseNumber = 'SADJ-2026-0101';

    await bench.warrant.copyAsync();

    expect(bench.report.hasPendingEdits).toBe(false);
    expect(bench.warrant.hasPendingEdits).toBe(false);
  });
});
