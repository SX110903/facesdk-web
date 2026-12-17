import { describe, expect, it } from 'vitest';
import { Sex } from '../../core/fichas/ficha';
import { FichaReader } from '../../core/fichas/fichaReader';
import { MdcCapture } from '../../core/fichas/mdcCapture';
import { RoleGenerator } from '../../core/roles/roleGenerator';
import { RoleTemplate } from '../../core/roles/roleTemplate';
import { filling, pngOf, sampleCapture, Workbench } from '../testing/workbench';
import { MissingDataViewModel } from './missingDataViewModel';
import { StatusKind } from './statusKind';
import type { TextDatum } from './textDatum';

const sampleLines = (capture = new MdcCapture()) => new RoleGenerator().generate(FichaReader.read(capture.toPage()).ficha);

describe('MainViewModel', () => {
  it('fills the ficha from the capture', async () => {
    const bench = Workbench.withCapture();
    await bench.readSampleAsync();

    const main = bench.main;
    expect(main.name.value).toBe('Iker Soto');
    expect(main.code.value).toBe('#KQRT');
    expect(main.gender.value).toBe('Masculino');
    expect(main.isMale).toBe(true);
    expect(main.age.value).toBe('23');
    expect(main.ethnicity.value).toBe('Afroamericano');
    expect(main.residence.value).toBe('Chamber');
    expect(main.activeByC.value).toBe('1');
    expect(main.bolos.value).toBe('0');
    expect(main.arrests.value).toBe('2');
    expect(main.photoMissing).toBe(false);
    expect(main.hasPreview).toBe(true);
    expect(main.isReading).toBe(false);
    expect(main.statusKind).toBe(StatusKind.Success);
  });

  it('tells the reading time with a decimal comma', async () => {
    const bench = Workbench.withCapture();
    await bench.readSampleAsync();

    expect(bench.main.status).toMatch(/^Leída en \d+,\d s\. /);
  });

  it('writes the four messages for the ficha read', async () => {
    const bench = Workbench.withCapture();
    await bench.readSampleAsync();

    expect(bench.main.lines.map((l) => l.text)).toEqual(sampleLines().map((l) => l.text));
    expect(bench.main.lines.map((l) => l.command)).toEqual(['/me', '/do', '/me', '/do']);
    expect(bench.main.lines.every((line) => line.isReady)).toBe(true);
  });

  it('highlights a doubtful field with its note', async () => {
    const bench = Workbench.withCapture(new MdcCapture({ gender: 'Xyz' }));
    await bench.readSampleAsync();

    const main = bench.main;
    expect(main.gender.needsReview).toBe(true);
    expect(main.gender.note).toContain('Xyz');
    expect(main.name.needsReview).toBe(false);
    expect(main.statusKind).toBe(StatusKind.Warning);
    expect(main.status).toContain('Revisa 1 campo');
  });

  it('editing a field clears its note and rewrites the messages', async () => {
    const bench = Workbench.withCapture(new MdcCapture({ gender: 'Xyz' }));
    await bench.readSampleAsync();

    bench.main.isFemale = true;
    bench.main.name.value = 'Lucía Prado';

    const main = bench.main;
    expect(main.gender.needsReview).toBe(false);
    expect(main.gender.value).toBe('Femenino');
    const ficha = FichaReader.read(new MdcCapture().toPage()).ficha.with({ name: 'Lucía Prado', sex: Sex.Female });
    expect(main.lines.map((l) => l.text)).toEqual(new RoleGenerator().generate(ficha).map((l) => l.text));
    expect(main.report.firstName.value).toBe('Lucía');
    expect(main.report.lastName.value).toBe('Prado');
  });

  it('copying a message puts it in the clipboard and moves the turn on', async () => {
    const bench = Workbench.withCapture();
    await bench.readSampleAsync();
    const main = bench.main;
    expect(main.lines[0].isNext).toBe(true);

    await main.lines[0].copyAsync();

    expect(bench.clipboard.text).toBe(sampleLines()[0].chatMessage);
    expect(main.lines[0].justCopied).toBe(true);
    expect(main.lines[0].isNext).toBe(false);
    expect(main.lines[1].isNext).toBe(true);
    expect([...main.copiedLines]).toEqual([1]);
  });

  it('the shortcut copies by number', async () => {
    const bench = Workbench.withCapture();
    await bench.readSampleAsync();

    await bench.main.copyLineCommand.execute('4');

    expect(bench.clipboard.text).toMatch(/^\/do La Ficha Gubernamental mostraría/);
  });

  it('a busy clipboard is reported, not thrown', async () => {
    const bench = Workbench.withCapture();
    await bench.readSampleAsync();
    bench.clipboard.busy = true;

    await bench.main.lines[0].copyAsync();

    expect(bench.clipboard.text).toBeNull();
    expect(bench.main.lines[0].justCopied).toBe(false);
    expect(bench.main.statusKind).toBe(StatusKind.Warning);
    expect(bench.main.status).toContain('portapapeles');
    expect(bench.main.copiedLines.size).toBe(0);
  });

  it('messages wait for the fields they need', () => {
    const main = Workbench.withCapture().main;

    expect(main.lines[0].isReady).toBe(false);
    expect(main.lines[0].missingHint).toContain('Falta ');
    expect(main.lines[1].isReady).toBe(true);
    expect(main.lines[1].missingHint).toBeNull();
    expect(main.lines[0].copyCommand.canExecute()).toBe(false);
  });

  it('without an engine the error shows in the status and nothing crashes', async () => {
    const bench = Workbench.withoutEngine();
    await bench.main.engineCheck;

    expect(bench.main.statusKind).toBe(StatusKind.Error);
    expect(bench.main.status).toBe('El motor de lectura no está disponible en esta instalación.');

    await bench.readSampleAsync();

    expect(bench.main.hasPreview).toBe(true);
    expect(bench.main.name.value).toBe('');
    expect(bench.main.statusKind).toBe(StatusKind.Error);
    expect(bench.main.status).toBe('El motor de lectura no está disponible en esta instalación.');
    expect(bench.main.isReading).toBe(false);
  });

  it('pasting without an image explains what to do', async () => {
    const bench = Workbench.withCapture();

    await bench.main.pasteAsync(null);

    expect(bench.main.statusKind).toBe(StatusKind.Error);
    expect(bench.main.status).toMatch(/^No hay ninguna imagen en el portapapeles\./);
    expect(bench.main.hasPreview).toBe(false);
  });

  it('pastes the image from the clipboard', async () => {
    const bench = Workbench.withCapture();

    await bench.main.pasteAsync(pngOf(sampleCapture()));

    expect(bench.main.hasPreview).toBe(true);
    expect(bench.main.name.value).toBe('Iker Soto');
  });

  it('rejects files that are not images', async () => {
    const bench = Workbench.withCapture();

    await bench.main.loadFileAsync(new File(['hola'], 'notas.txt', { type: 'text/plain' }));

    expect(bench.main.statusKind).toBe(StatusKind.Error);
    expect(bench.main.status).toContain('PNG, JPG, BMP, GIF o WEBP');
    expect(bench.engine.calls).toBe(0);
  });

  it('reports a capture without a ficha', async () => {
    const bench = Workbench.withCapture(
      new MdcCapture({
        name: '',
        caption: null,
        identification: null,
        gender: '',
        residence: '',
        age: '',
        ethnicity: '',
        activeByC: null,
        bolos: null,
        arrests: null,
      }),
    );

    await bench.readSampleAsync();

    expect(bench.main.statusKind).toBe(StatusKind.Error);
    expect(bench.main.status).toMatch(/^No encuentro una Ficha Gubernamental/);
  });

  it('the welcome card asks for the agent once', () => {
    const bench = Workbench.withCapture();
    expect(bench.main.showWelcome).toBe(true);

    bench.report.agent = 'Ana Ruiz [1234]';

    expect(bench.main.showWelcome).toBe(false);
    expect(bench.report.needsAgent).toBe(false);
    expect(bench.store.load().agent).toBe('Ana Ruiz [1234]');
  });

  it('the welcome card can be dismissed', async () => {
    const bench = Workbench.withCapture();

    await bench.main.dismissWelcomeCommand.execute();

    expect(bench.main.showWelcome).toBe(false);
    expect(bench.report.needsAgent).toBe(true);
  });

  it('changing the template rewrites the messages and is saved', () => {
    const bench = Workbench.withCapture();

    bench.main.program = 'CaraMatch';
    bench.main.scope = 'nacional';

    expect(bench.main.lines[1].text).toContain('CaraMatch comenzaría a comparar');
    expect(bench.main.lines[1].text).toContain('a nivel nacional');
    expect(bench.store.load().template).toEqual(new RoleTemplate('CaraMatch', 'nacional'));
  });

  it('the primary button is capture first and copy after', async () => {
    const bench = Workbench.withCapture();
    const main = bench.main;
    expect(main.captureIsPrimary).toBe(main.canCaptureScreen);
    expect(main.pasteIsPrimary).toBe(!main.canCaptureScreen);

    await bench.readSampleAsync();

    expect(main.captureIsPrimary).toBe(false);
    expect(main.pasteIsPrimary).toBe(false);
    expect(main.lines[0].isNext).toBe(true);
  });

  it('the problem report goes to the clipboard without ficha data', async () => {
    const bench = Workbench.withCapture();
    await bench.readSampleAsync();

    await bench.main.copyProblemReportAsync();

    const report = bench.clipboard.text!;
    expect(report).toContain('Motor de lectura: listo');
    expect(report).toContain('Último estado: Leída en');
    expect(report).not.toContain('Iker');
    expect(report).not.toContain('KQRT');
    expect(bench.main.statusKind).toBe(StatusKind.Success);
  });

  it('the problem report leaves out the person even when the last status names the saved file', async () => {
    const bench = Workbench.withCapture();
    await bench.readSampleAsync();
    bench.report.agent = 'Ana Ruiz [1234]';
    bench.report.requester = 'Luis Vega';
    bench.report.ticket = '4821';
    bench.report.match = '97';
    await bench.report.savePngAsync();
    expect(bench.main.status).toContain('Iker Soto #KQRT');

    await bench.main.copyProblemReportAsync();

    expect(bench.clipboard.text).toContain('Último estado: PNG guardado: Informe TI');
    expect(bench.clipboard.text).not.toContain('Iker');
    expect(bench.clipboard.text).not.toContain('KQRT');
  });

  it('an unexpected failure is told in the status bar', () => {
    const bench = Workbench.withCapture();

    bench.main.showFailure(new Error('se rompió algo'));

    expect(bench.main.statusKind).toBe(StatusKind.Error);
    expect(bench.main.status).toContain('se rompió algo');
    expect(bench.main.status).toContain('Informar de un problema');
  });

  it('lists what the report is missing in the order it is asked', async () => {
    const bench = Workbench.withCapture(new MdcCapture({ gender: '', arrests: null }));
    const beforeReading = bench.main.missingReportData();
    expect(beforeReading.map((datum) => datum.label)).toEqual([
      'Agente resolutor',
      'Solicitante',
      'Ticket',
      'Coincidencia (%)',
      'Nombre',
      'Código',
      'Género',
      'Edad',
      'Raza',
      'Residencia',
      'ByC activos',
      'BOLO',
      'Arrestos',
    ]);
    const gender = beforeReading.find((datum) => datum.label === 'Género') as TextDatum;
    expect(gender.choices).toEqual(['Masculino', 'Femenino']);

    bench.report.agent = 'Ana Ruiz [1234]';
    bench.report.ticket = '4821';
    bench.report.match = '97';
    await bench.readSampleAsync();

    const afterReading = MissingDataViewModel.forReport(bench.main.missingReportData());
    expect(filling.labels(afterReading)).toEqual(['Solicitante', 'Género', 'Arrestos']);
    filling.text(afterReading, 'Solicitante').value = 'Luis Vega';
    filling.text(afterReading, 'Género').value = 'Femenino';
    filling.text(afterReading, 'Arrestos').value = '3';
    afterReading.apply();

    expect(bench.main.missingReportData()).toEqual([]);
    expect(bench.main.isFemale).toBe(true);
    expect(bench.store.load().requester).toBe('Luis Vega');
    expect(bench.report.observations.value).toContain('femenino');
    expect(bench.report.observations.value).toContain('3 arrestos');
  });
});
