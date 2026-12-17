import { describe, expect, it } from 'vitest';
import { TiReport } from '../../core/informes/tiReport';
import { PenalCode } from '../../core/penal/penalCode';
import { RoleTemplate } from '../../core/roles/roleTemplate';
import { Workbench } from '../testing/workbench';
import type { MainViewModel } from './mainViewModel';
import { StatusKind } from './statusKind';

/**
 * «Nuevo documento» como lo ve la página: activo y destacado según lo último que se le avisó,
 * que es lo único que llega a un botón enlazado.
 */
class BoundButton {
  isEnabled: boolean;
  isHighlighted: boolean;

  constructor(main: MainViewModel) {
    this.isEnabled = main.newDocumentCommand.canExecute();
    this.isHighlighted = main.newDocumentIsPrimary;
    main.newDocumentCommand.subscribe(() => (this.isEnabled = main.newDocumentCommand.canExecute()));
    main.subscribe((property) => {
      if (property === 'newDocumentIsPrimary') {
        this.isHighlighted = main.newDocumentIsPrimary;
      }
    });
  }
}

describe('New document', () => {
  it('is disabled while there is nothing to clear', async () => {
    const bench = Workbench.withCapture();
    const command = bench.main.newDocumentCommand;
    let announced = 0;
    command.subscribe(() => announced++);
    expect(command.canExecute()).toBe(false);

    await bench.readSampleAsync();

    expect(command.canExecute()).toBe(true);
    expect(announced).toBeGreaterThan(0);
  });

  it('something typed without a capture is already something to clear', () => {
    const bench = Workbench.withCapture();

    bench.report.ticket = '4821';

    expect(bench.main.newDocumentCommand.canExecute()).toBe(true);
  });

  it('anything it would undo is something to clear', () => {
    const changes: ((main: MainViewModel) => void)[] = [
      (main) => (main.isWarrantNeeded = true),
      (main) => (main.photoMissing = true),
      (main) => (main.age.value = '31'),
    ];
    for (const change of changes) {
      const bench = Workbench.withCapture();
      const button = new BoundButton(bench.main);

      change(bench.main);

      expect(button.isEnabled).toBe(true);
    }
  });

  it('fields typed by hand can still be cleared once a message has carried them', async () => {
    const bench = Workbench.withCapture();
    bench.main.code.value = '#ZT4R';
    bench.main.isFemale = true;
    await bench.main.lines[0].copyAsync();
    expect(bench.main.newDocumentCommand.canExecute()).toBe(true);

    await bench.main.startOverAsync();

    expect(bench.dialogs.confirmations).toEqual([]);
    expect(bench.main.code.value).toBe('');
  });

  it('leaves Tai as freshly opened', async () => {
    const fresh = Workbench.withCapture();
    const bench = Workbench.withCapture();
    const main = bench.main;
    await bench.readSampleAsync();
    await main.lines[0].copyAsync();
    main.photoMissing = true;
    main.isWarrantNeeded = true;
    bench.report.ticket = '4821';
    bench.report.match = '97';
    bench.report.reason = 'Otro motivo';
    bench.warrant.caseNumber = 'SADJ-2026-0101';
    bench.warrant.facts = 'Emboscada a dos agentes en Joshua Road.';
    bench.warrant.charges.add(PenalCode.find('8.7')!);
    bench.warrant.evidenceKinds[0].isChecked = true;
    await bench.report.copyAsync();

    await main.startOverAsync();

    const fields = [main.name, main.code, main.gender, main.age, main.ethnicity, main.residence, main.activeByC, main.bolos, main.arrests];
    expect(fields.map((field) => field.value)).toEqual(fields.map(() => ''));
    expect(main.isMale).toBe(false);
    expect(main.isFemale).toBe(false);
    expect(main.photoMissing).toBe(false);
    expect(main.hasPreview).toBe(false);
    expect(main.preview).toBeNull();
    expect(main.capture).toBeNull();
    expect(main.sources.size).toBe(0);
    expect(main.copiedLines.size).toBe(0);
    expect(main.isReading).toBe(false);
    expect(main.isWarrantNeeded).toBe(false);
    const lineState = (m: MainViewModel) => m.lines.map((line) => [line.text, line.isReady, line.isNext]);
    expect(lineState(main)).toEqual(lineState(fresh.main));
    expect(bench.report.ticket).toBe('');
    expect(bench.report.match).toBe('');
    expect(bench.report.reason).toBe(TiReport.reason);
    expect(bench.report.relatedInvestigation).toBe(TiReport.relatedInvestigation);
    expect(bench.report.observations.value).toBe(fresh.report.observations.value);
    expect(bench.report.caption.value).toBe('');
    expect(bench.report.hasPhoto).toBe(false);
    expect(bench.report.feedback).toBe(fresh.report.feedback);
    expect(bench.warrant.caseNumber).toBe('');
    expect(bench.warrant.facts).toBe('');
    expect(bench.warrant.charges.chosen).toEqual([]);
    expect(bench.warrant.evidence).toHaveLength(1);
    expect(bench.warrant.fullName.value).toBe('');
    expect(bench.warrant.feedback).toBe(fresh.warrant.feedback);
    expect(main.status).toBe(fresh.main.status);
    expect(main.statusKind).toBe(StatusKind.Info);
    expect(main.newDocumentCommand.canExecute()).toBe(false);
    expect(main.newDocumentIsPrimary).toBe(false);
    expect(main.captureIsPrimary).toBe(fresh.main.captureIsPrimary);
    expect(main.pasteIsPrimary).toBe(fresh.main.pasteIsPrimary);
  });

  it('tells the page once there is nothing left to clear', async () => {
    const bench = Workbench.withCapture();
    await bench.readSampleAsync();
    await bench.report.copyAsync();
    const button = new BoundButton(bench.main);
    expect(button.isEnabled).toBe(true);
    expect(button.isHighlighted).toBe(true);

    await bench.main.startOverAsync();

    expect(button.isEnabled).toBe(false);
    expect(button.isHighlighted).toBe(false);
  });

  it('the messages start again from the first', async () => {
    const bench = Workbench.withCapture();
    await bench.readSampleAsync();
    await bench.main.lines[0].copyAsync();

    await bench.main.startOverAsync();
    bench.main.code.value = '#ZT4R';
    bench.main.isFemale = true;

    expect(bench.main.lines[0].isNext).toBe(true);
  });

  it('a capture still being read does not come back afterwards', async () => {
    const fresh = Workbench.withCapture();
    const bench = Workbench.withCapture();
    let open = () => {};
    bench.engine.gate = new Promise((resolve) => (open = resolve));
    const reading = bench.readSampleAsync();
    await bench.engine.started;
    expect(bench.main.isReading).toBe(true);

    await bench.main.startOverAsync();
    open();
    await reading;

    expect(bench.main.isReading).toBe(false);
    expect(bench.main.hasPreview).toBe(false);
    expect(bench.main.name.value).toBe('');
    expect(bench.main.status).toBe(fresh.main.status);
    expect(bench.main.newDocumentCommand.canExecute()).toBe(false);
  });

  it('keeps what is remembered from one time to the next', async () => {
    const bench = Workbench.withCapture();
    await bench.readSampleAsync();
    bench.report.agent = 'Ana Ruiz [1234]';
    bench.report.requester = 'Luis Vega';
    bench.report.requesterDepartment = 'Fiscalía';
    bench.warrant.prosecutor = 'Elena Soto';
    bench.warrant.court = 'Tribunal de Paleto';
    bench.warrant.signPlace = 'Paleto Bay';
    bench.main.program = 'CaraMatch';
    bench.main.scope = 'nacional';
    await bench.main.dismissWelcomeCommand.execute();

    await bench.main.startOverAsync();

    expect(bench.report.agent).toBe('Ana Ruiz [1234]');
    expect(bench.report.requester).toBe('Luis Vega');
    expect(bench.report.requesterDepartment).toBe('Fiscalía');
    expect(bench.warrant.prosecutor).toBe('Elena Soto');
    expect(bench.warrant.court).toBe('Tribunal de Paleto');
    expect(bench.warrant.signPlace).toBe('Paleto Bay');
    expect(bench.store.load().template).toEqual(new RoleTemplate('CaraMatch', 'nacional'));
    expect(bench.main.lines[1].text).toContain('CaraMatch');
    expect(bench.main.showWelcome).toBe(false);
  });

  it('asks before throwing away what never went out', async () => {
    const bench = Workbench.withCapture();
    await bench.readSampleAsync();
    bench.report.ticket = '4821';
    bench.dialogs.answer = () => false;

    await bench.main.startOverAsync();

    expect(bench.dialogs.confirmations).toHaveLength(1);
    const [question] = bench.dialogs.confirmations;
    expect(question.title).toBe('¿Empezar otro documento?');
    expect(question.message).toBe('Lo que has escrito y todavía no has copiado ni guardado se va a perder.');
    expect(question.accept).toBe('Empezar otro');
    expect(question.cancel).toBe('Seguir con este');
    expect(bench.report.ticket).toBe('4821');
    expect(bench.main.name.value).toBe('Iker Soto');
    expect(bench.main.hasPreview).toBe(true);

    bench.dialogs.answer = () => true;
    await bench.main.startOverAsync();

    expect(bench.report.ticket).toBe('');
    expect(bench.main.name.value).toBe('');
  });

  it('does not ask when the capture is all there is', async () => {
    const bench = Workbench.withCapture();
    await bench.readSampleAsync();

    await bench.main.startOverAsync();

    expect(bench.dialogs.confirmations).toEqual([]);
    expect(bench.main.name.value).toBe('');
  });

  it('does not ask once what was typed has gone out', async () => {
    const bench = Workbench.withCapture();
    await bench.readSampleAsync();
    bench.report.ticket = '4821';
    bench.report.match = '97';
    await bench.report.copyAsync();

    await bench.main.startOverAsync();

    expect(bench.dialogs.confirmations).toEqual([]);
    expect(bench.report.ticket).toBe('');
  });

  it('a field corrected by hand is work until a message carries it', async () => {
    const bench = Workbench.withCapture();
    await bench.readSampleAsync();
    bench.main.name.value = 'Iker Soto Ruiz';
    bench.dialogs.answer = () => false;

    await bench.main.startOverAsync();
    expect(bench.dialogs.confirmations).toHaveLength(1);

    await bench.main.lines[0].copyAsync();
    await bench.main.startOverAsync();

    expect(bench.dialogs.confirmations).toHaveLength(1);
    expect(bench.main.name.value).toBe('');
  });

  it('a field corrected by hand goes out with the report too', async () => {
    const bench = Workbench.withCapture();
    await bench.readSampleAsync();
    bench.main.name.value = 'Iker Soto Ruiz';

    await bench.report.copyAsync();
    expect(bench.main.newDocumentIsPrimary).toBe(true);
    await bench.main.startOverAsync();

    expect(bench.dialogs.confirmations).toEqual([]);
    expect(bench.main.name.value).toBe('');
  });

  it('what was corrected in a ficha goes away with it', async () => {
    const bench = Workbench.withCapture();
    await bench.readSampleAsync();
    bench.main.name.value = 'Iker Soto Ruiz';
    await bench.readSampleAsync();

    await bench.main.startOverAsync();

    expect(bench.dialogs.confirmations).toEqual([]);
    expect(bench.main.name.value).toBe('');
  });

  it('a ticked box is not something written', async () => {
    const bench = Workbench.withCapture();
    await bench.readSampleAsync();
    bench.main.photoMissing = true;
    bench.main.isWarrantNeeded = true;

    await bench.main.startOverAsync();

    expect(bench.dialogs.confirmations).toEqual([]);
    expect(bench.main.photoMissing).toBe(false);
    expect(bench.main.isWarrantNeeded).toBe(false);
  });

  it('what is typed in the request is work too', async () => {
    const bench = Workbench.withCapture();
    bench.main.isWarrantNeeded = true;
    bench.warrant.facts = 'Emboscada a dos agentes en Joshua Road.';
    bench.dialogs.answer = () => false;

    await bench.main.startOverAsync();

    expect(bench.dialogs.confirmations).toHaveLength(1);
    expect(bench.warrant.facts).toBe('Emboscada a dos agentes en Joshua Road.');
    expect(bench.main.isWarrantNeeded).toBe(true);
  });

  it('is the highlighted button once the report has gone out', async () => {
    const bench = Workbench.withCapture();
    const main = bench.main;
    await bench.readSampleAsync();
    const button = new BoundButton(main);
    const announced: string[] = [];
    main.subscribe((property) => announced.push(property));
    expect(button.isHighlighted).toBe(false);
    expect(main.reportIsPrimary).toBe(true);

    await bench.report.copyAsync();

    expect(button.isHighlighted).toBe(true);
    expect(main.reportIsPrimary).toBe(false);
    expect(announced).toContain('reportIsPrimary');

    bench.report.ticket = '4821';

    expect(button.isHighlighted).toBe(false);
    expect(main.reportIsPrimary).toBe(true);
  });

  it('a correction after the report went out puts it back to do', async () => {
    const bench = Workbench.withCapture();
    const main = bench.main;
    await bench.readSampleAsync();
    await bench.report.copyAsync();
    const button = new BoundButton(main);

    main.name.value = 'Iker Soto Ruiz';
    expect(button.isHighlighted).toBe(false);
    expect(main.reportIsPrimary).toBe(true);

    await main.lines[0].copyAsync();
    expect(main.newDocumentIsPrimary).toBe(false);
    expect(main.reportIsPrimary).toBe(true);

    await bench.report.copyAsync();
    expect(button.isHighlighted).toBe(true);

    main.photoMissing = true;
    expect(button.isHighlighted).toBe(false);
  });

  it('a capture that could not be read can be cleared too', async () => {
    const bench = Workbench.withoutEngine();
    const button = new BoundButton(bench.main);
    expect(button.isEnabled).toBe(false);

    await bench.readSampleAsync();
    expect(bench.main.hasPreview).toBe(true);
    expect(button.isEnabled).toBe(true);

    await bench.main.startOverAsync();
    expect(bench.main.hasPreview).toBe(false);
    expect(button.isEnabled).toBe(false);
  });

  it('copying only the messages does not highlight it', async () => {
    const bench = Workbench.withCapture();
    await bench.readSampleAsync();

    for (const line of bench.main.lines) {
      await line.copyAsync();
    }

    expect(bench.main.newDocumentIsPrimary).toBe(false);
    expect(bench.main.reportIsPrimary).toBe(true);
  });

  it('for a warrant it waits until both documents have gone out', async () => {
    const bench = Workbench.withCapture();
    const main = bench.main;
    await bench.readSampleAsync();
    main.isWarrantNeeded = true;
    expect(main.saveBothIsPrimary).toBe(true);
    expect(main.reportIsPrimary).toBe(false);

    await bench.report.copyAsync();
    expect(main.newDocumentIsPrimary).toBe(false);
    expect(main.saveBothIsPrimary).toBe(true);

    await main.saveBothAsync();
    expect(main.newDocumentIsPrimary).toBe(true);
    expect(main.saveBothIsPrimary).toBe(false);
  });

  it('another capture is another job to finish', async () => {
    const bench = Workbench.withCapture();
    await bench.readSampleAsync();
    await bench.report.copyAsync();
    const button = new BoundButton(bench.main);
    expect(button.isHighlighted).toBe(true);

    await bench.readSampleAsync();

    expect(button.isHighlighted).toBe(false);
    expect(bench.main.reportIsPrimary).toBe(true);
  });

  it('the command of the button starts over', async () => {
    const bench = Workbench.withCapture();
    await bench.readSampleAsync();

    await bench.main.newDocumentCommand.execute();

    expect(bench.main.hasPreview).toBe(false);
    expect(bench.main.name.value).toBe('');
  });
});
