import { describe, expect, it } from 'vitest';
import { PenalCode } from '../../core/penal/penalCode';
import { filling, Workbench } from '../testing/workbench';
import type { MissingDataViewModel } from './missingDataViewModel';
import { StatusKind } from './statusKind';

const reportFile = 'Informe TI Iker Soto #KQRT.pdf';
const warrantFile = 'Solicitud de Busca y Captura Iker Soto #KQRT.pdf';

// Una ficha leída y todo lo que piden los dos documentos.
async function ready(): Promise<Workbench> {
  const bench = Workbench.withCapture();
  await bench.readSampleAsync();
  bench.report.agent = 'Ana Ruiz [1234]';
  bench.report.requester = 'Luis Vega';
  bench.report.ticket = '4821';
  bench.report.match = '97';
  bench.main.isWarrantNeeded = true;
  bench.warrant.prosecutor = 'Elena Soto';
  bench.warrant.caseNumber = 'SADJ-2026-0101';
  bench.warrant.facts = 'Emboscada a dos agentes en Joshua Road.';
  bench.warrant.charges.add(PenalCode.find('8.7')!);
  return bench;
}

function fillIn(missing: MissingDataViewModel): void {
  filling.text(missing, 'Agente resolutor').value = 'Ana Ruiz [1234]';
  filling.text(missing, 'Solicitante').value = 'Luis Vega';
  filling.text(missing, 'Ticket').value = '4821';
  filling.text(missing, 'Coincidencia (%)').value = '97';
  filling.text(missing, 'Número de causa').value = 'SADJ-2026-0101';
  filling.text(missing, 'Fiscal solicitante').value = 'Elena Soto';
  filling.text(missing, 'Motivo y hechos').value = 'Emboscada a dos agentes en Joshua Road.';
  filling.charges(missing).add(PenalCode.find('8.7')!);
  expect(missing.isComplete).toBe(true);
}

const text = async (blob: Blob) => Buffer.from(await blob.arrayBuffer()).toString('latin1');

describe('Saving both documents', () => {
  it('asks once for everything both documents lack', async () => {
    const bench = Workbench.withCapture();
    await bench.readSampleAsync();
    bench.main.isWarrantNeeded = true;
    bench.dialogs.fill = () => false;

    await bench.main.saveBothAsync();

    expect(bench.dialogs.asked).toHaveLength(1);
    const [asked] = bench.dialogs.asked;
    expect(filling.labels(asked)).toEqual([
      'Agente resolutor',
      'Solicitante',
      'Ticket',
      'Coincidencia (%)',
      'Número de causa',
      'Fiscal solicitante',
      'Motivo y hechos',
      'Delitos',
    ]);
    expect(asked.accept).toBe('Generar los dos documentos');
    expect(filling.text(asked, 'Motivo y hechos').isLong).toBe(true);
    expect(filling.text(asked, 'Ticket').isLong).toBe(false);
    expect(bench.dialogs.saved).toEqual([]);
    expect(bench.main.status).toBe('Los dos documentos se generarán cuando tengan todos los datos.');
    expect(bench.main.statusKind).toBe(StatusKind.Info);
  });

  it('without a ficha it asks who is wanted only once', () => {
    const bench = Workbench.withCapture();

    expect(bench.main.missingDataForBoth().map((datum) => datum.label)).toEqual([
      'Agente resolutor',
      'Solicitante',
      'Ticket',
      'Coincidencia (%)',
      'Número de causa',
      'Fiscal solicitante',
      'Motivo y hechos',
      'Delitos',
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
  });

  it('what is typed in the dialog only counts if it is accepted', async () => {
    const bench = Workbench.withCapture();
    await bench.readSampleAsync();
    bench.main.isWarrantNeeded = true;
    bench.dialogs.fill = (missing) => {
      fillIn(missing);
      return false;
    };

    await bench.main.saveBothAsync();

    expect(bench.report.ticket).toBe('');
    expect(bench.report.agent).toBe('');
    expect(bench.warrant.caseNumber).toBe('');
    expect(bench.warrant.prosecutor).toBe('');
    expect(bench.warrant.facts).toBe('');
    expect(bench.warrant.charges.chosen).toEqual([]);
    expect(bench.dialogs.saved).toEqual([]);
  });

  it('saves the report and the request together, each with its name', async () => {
    const bench = Workbench.withCapture();
    await bench.readSampleAsync();
    bench.main.isWarrantNeeded = true;
    bench.dialogs.fill = (missing) => {
      fillIn(missing);
      return true;
    };

    await bench.main.saveBothAsync();

    expect(bench.dialogs.saved).toHaveLength(1);
    const [files] = bench.dialogs.saved;
    expect(files.map((file) => file.name)).toEqual([reportFile, warrantFile]);
    for (const file of files) {
      expect((await text(file.blob)).slice(0, 5)).toBe('%PDF-');
    }

    expect(bench.report.ticket).toBe('4821');
    expect(bench.report.match).toBe('97');
    expect(bench.warrant.caseNumber).toBe('SADJ-2026-0101');
    expect(bench.warrant.facts).toBe('Emboscada a dos agentes en Joshua Road.');
    expect(bench.warrant.charges.chosen.map((charge) => charge.article)).toEqual(['Código Penal, Art. 8.7']);
    const stored = bench.store.load();
    expect(stored.agent).toBe('Ana Ruiz [1234]');
    expect(stored.requester).toBe('Luis Vega');
    expect(stored.prosecutor).toBe('Elena Soto');
  });

  it('each pdf is the page of its own document', async () => {
    const bench = await ready();

    await bench.main.saveBothAsync();

    const [report, warrant] = await Promise.all(bench.dialogs.saved[0].map((file) => text(file.blob)));
    for (const pdf of [report, warrant]) {
      expect(pdf).toContain('/Count 1');
    }

    expect(warrant).toContain('(Solicitud de Orden de Busca y Captura)');
    expect(report).not.toContain('(Solicitud de Orden de Busca y Captura)');
  });

  it('does not ask anything when nothing is missing', async () => {
    const bench = await ready();

    await bench.main.saveBothAsync();

    expect(bench.dialogs.asked).toEqual([]);
    expect(bench.dialogs.confirmations).toEqual([]);
    expect(bench.dialogs.saved[0].map((file) => file.name)).toEqual([reportFile, warrantFile]);
  });

  it('warns when only the recognition backs the request', async () => {
    const bench = await ready();

    await bench.main.saveBothAsync();

    expect(bench.main.statusKind).toBe(StatusKind.Warning);
    expect(bench.main.status).toMatch(/^Guardados los dos PDF\. /);
    expect(bench.main.status).toContain('solo se apoya en el reconocimiento facial');
  });

  it('names the files when the request has more evidence', async () => {
    const bench = await ready();
    bench.warrant.evidenceKinds[1].isChecked = true;
    bench.warrant.evidence[1].description.value = 'Grabación de la cámara corporal del agente.';

    await bench.main.saveBothAsync();

    expect(bench.main.statusKind).toBe(StatusKind.Success);
    expect(bench.main.status).toBe(`Guardados: ${reportFile} y ${warrantFile}.`);
    expect(bench.main.newDocumentIsPrimary).toBe(true);
  });

  it('names the folder they were saved in, as on desktop', async () => {
    const bench = await ready();
    bench.dialogs.folder = 'Casos';

    await bench.main.saveBothAsync();
    expect(bench.main.status).toMatch(/^Guardados los dos PDF en «Casos»\. La solicitud solo se apoya/);

    bench.warrant.evidenceKinds[1].isChecked = true;
    bench.warrant.evidence[1].description.value = 'Grabación de la cámara corporal del agente.';
    await bench.main.saveBothAsync();
    expect(bench.main.status).toBe(`Guardados en «Casos»: ${reportFile} y ${warrantFile}.`);
  });

  // El navegador solo abre el selector nada más hacer clic: dibujar las dos hojas antes puede agotar ese plazo.
  it('chooses the folder before drawing either document', async () => {
    const bench = await ready();
    const render = bench.render;
    const drawn: string[] = [];
    bench.render = (document) => {
      drawn.push(document.title);
      return render(document);
    };
    let drawnWhenChosen: string[] = [];
    bench.dialogs.save = () => {
      drawnWhenChosen = [...drawn];
      return true;
    };

    await bench.main.saveBothAsync();

    expect(drawnWhenChosen).toEqual([]);
    expect(drawn).toEqual(['Informe Técnico TI', 'Solicitud de Orden de Busca y Captura']);
  });

  it('while both are being saved, a second click or a copy of either starts nothing', async () => {
    const bench = await ready();

    const saving = bench.main.saveBothAsync();
    expect([bench.report.isBusy, bench.warrant.isBusy]).toEqual([true, true]);
    await bench.main.saveBothAsync();
    await bench.report.copyAsync();
    expect(await bench.warrant.savePdfAsync()).toBe(false);
    await saving;

    expect(bench.dialogs.saved).toHaveLength(1);
    expect(bench.clipboard.image).toBeNull();
    expect([bench.report.isBusy, bench.warrant.isBusy]).toEqual([false, false]);
  });

  it('asks before saving two documents that name different people', async () => {
    const bench = await ready();
    bench.warrant.fullName.value = 'Iker Sotelo';
    bench.dialogs.answer = () => false;

    await bench.main.saveBothAsync();

    expect(bench.dialogs.confirmations).toHaveLength(1);
    const [question] = bench.dialogs.confirmations;
    expect(question.title).toBe('El informe y la solicitud no nombran a la misma persona');
    expect(question.message).toContain('«Iker Soto #KQRT»');
    expect(question.message).toContain('«Iker Sotelo #KQRT»');
    expect(question.accept).toBe('Guardar de todos modos');
    expect(question.cancel).toBe('Revisar');
    expect(bench.dialogs.saved).toEqual([]);
    expect(bench.main.statusKind).toBe(StatusKind.Info);
    expect(bench.main.status).toMatch(/^Revisa el nombre y el código/);

    bench.dialogs.answer = () => true;
    await bench.main.saveBothAsync();

    expect(bench.dialogs.saved[0]).toHaveLength(2);
  });

  it('a different code is also a different person', async () => {
    const bench = await ready();
    bench.warrant.identification.value = '#KQRX';
    bench.dialogs.answer = () => false;

    await bench.main.saveBothAsync();

    expect(bench.dialogs.confirmations).toHaveLength(1);
    expect(bench.dialogs.saved).toEqual([]);
  });

  it('closing the save picker draws nothing, saves nothing and says nothing', async () => {
    const bench = await ready();
    bench.dialogs.save = () => false;
    let drawn = 0;
    bench.render = async () => {
      drawn++;
      throw new Error('no se tenía que dibujar');
    };
    const status = bench.main.status;

    await bench.main.saveBothAsync();

    expect(drawn).toBe(0);
    expect(bench.dialogs.saved).toEqual([]);
    expect(bench.main.status).toBe(status);
    expect(bench.main.newDocumentIsPrimary).toBe(false);
  });

  it('if the report cannot be made, nothing is saved and it says why', async () => {
    const bench = await ready();
    bench.render = () => Promise.reject(new Error('sin memoria'));

    await bench.main.saveBothAsync();

    expect(bench.dialogs.saved.flat()).toEqual([]);
    expect(bench.main.statusKind).toBe(StatusKind.Error);
    expect(bench.main.status).toBe('No he podido guardar el PDF: sin memoria');
    expect(bench.report.feedback).toBe('No he podido guardar el PDF: sin memoria');
  });

  it('if the request fails after the report is saved, it says that only the report was saved', async () => {
    const bench = await ready();
    const render = bench.render;
    bench.render = (document) => (document === bench.warrant ? Promise.reject(new Error('sin memoria')) : render(document));

    await bench.main.saveBothAsync();

    expect(bench.dialogs.saved[0].map((file) => file.name)).toEqual([reportFile]);
    expect(bench.main.statusKind).toBe(StatusKind.Error);
    expect(bench.main.status).toBe('Solo se ha guardado el informe. No he podido guardar el PDF: sin memoria');
    expect(bench.report.feedback).toBe(`PDF guardado: ${reportFile}`);
    expect(bench.report.hasPendingEdits).toBe(false);
    expect(bench.warrant.feedback).toBe('No he podido guardar el PDF: sin memoria');
  });

  it('if the browser cannot save them, it says so', async () => {
    const bench = await ready();
    bench.dialogs.save = () => {
      throw new Error('disco lleno');
    };

    await bench.main.saveBothAsync();

    expect(bench.main.statusKind).toBe(StatusKind.Error);
    expect(bench.main.status).toBe('No he podido guardar los PDF: disco lleno');
    expect(bench.main.newDocumentIsPrimary).toBe(false);
  });

  it('the command of the button does the same', async () => {
    const bench = await ready();

    await bench.main.saveBothCommand.execute();

    expect(bench.dialogs.saved[0]).toHaveLength(2);
  });
});
