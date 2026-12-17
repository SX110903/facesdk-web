import { describe, expect, it } from 'vitest';
import { Ficha, Sex } from '../../core/fichas/ficha';
import { TiReport } from '../../core/informes/tiReport';
import { CaptureSource } from '../../ocr/captureSource';
import { filling, pngOf, sampleCapture, Workbench } from '../testing/workbench';
import { StatusKind } from './statusKind';

const marta = new Ficha({
  name: 'Marta Ibáñez Cano',
  code: '#ZT4R',
  sex: Sex.Female,
  age: 31,
  ethnicity: 'Caucásica',
  residence: 'Vinewood',
  activeByC: 0,
  bolos: 1,
  arrests: 3,
});

const samplePhoto = async () => pngOf(sampleCapture());

function complete(bench: Workbench): void {
  bench.report.useFicha(marta);
  bench.report.agent = 'Ana Ruiz [1234]';
  bench.report.ticket = '4821';
  bench.report.match = '97 %';
}

describe('ReportViewModel', () => {
  it('takes its texts from the ficha', () => {
    const report = Workbench.withCapture().report;

    report.useFicha(marta);

    expect(report.firstName.value).toBe(TiReport.firstName(marta));
    expect(report.lastName.value).toBe(TiReport.lastName(marta));
    expect(report.id.value).toBe('#ZT4R');
    expect(report.caption.value).toBe('Marta Ibáñez Cano #ZT4R');
    expect(report.observations.value).toBe(TiReport.observations(marta));
    expect(report.date.value).toBe(TiReport.date(new Date()));
    expect(report.suggestedFileName('png')).toBe('Informe TI Marta Ibáñez Cano #ZT4R.png');
    expect(report.suggestedFileName('pdf')).toBe('Informe TI Marta Ibáñez Cano #ZT4R.pdf');
  });

  it('another capture forgets the match of the previous person', () => {
    const report = Workbench.withCapture().report;
    report.ticket = 'Extraordinario / 0147';
    report.match = '96';
    report.rolesLink = 'https://ejemplo.test/roles';

    // Lo escrito antes de la primera captura es de esa persona y se queda.
    report.useCapture(sampleCapture(), null);
    expect(report.match).toBe('96');

    report.useCapture(sampleCapture(), null);

    expect(report.ticket).toBe('Extraordinario / 0147');
    expect(report.match).toBe('');
    expect(report.rolesLink).toBe('');
  });

  it('clearing starts another case and keeps who signs', async () => {
    const report = Workbench.withCapture().report;
    report.agent = 'Ana Ruiz [1234]';
    report.useFicha(marta);
    await report.usePhotoAsync(samplePhoto);
    report.ticket = 'Extraordinario / 0147';
    report.match = '96';
    report.reason = 'Otro motivo';
    report.additionalObservations = 'Segundo fotograma revisado.';
    report.observations.value = 'Notas a mano.';
    expect(report.hasPhoto).toBe(true);

    report.clear();

    expect(report.agent).toBe('Ana Ruiz [1234]');
    expect(report.ticket).toBe('');
    expect(report.match).toBe('');
    expect(report.reason).toBe(TiReport.reason);
    expect(report.firstName.value).toBe('');
    expect(report.id.value).toBe('');
    expect(report.observations.value).toBe('');
    expect(report.additionalObservations).toBe('');
    expect(report.hasPhoto).toBe(false);

    report.useFicha(marta);
    expect(report.observations.value).toBe(TiReport.observations(marta));
  });

  it('keeps what the user typed until the next capture', () => {
    const report = Workbench.withCapture().report;
    report.useFicha(marta);

    report.lastName.value = 'Ibáñez';
    report.useFicha(marta.with({ name: 'Marta Ibáñez' }));

    expect(report.lastName.value).toBe('Ibáñez');
    expect(report.caption.value).toBe('Marta Ibáñez #ZT4R');

    report.useCapture(sampleCapture(), null);
    report.useFicha(marta);
    expect(report.lastName.value).toBe(TiReport.lastName(marta));
  });

  it('remembers who signs and who asks', () => {
    const bench = Workbench.withCapture();

    bench.report.agent = 'Ana Ruiz [1234]';
    bench.report.requester = 'Luis Vega';
    bench.report.requesterDepartment = 'Fiscalía';

    const saved = bench.store.load();
    expect(saved.agent).toBe('Ana Ruiz [1234]');
    expect(saved.requester).toBe('Luis Vega');
    expect(saved.requesterDepartment).toBe('Fiscalía');
  });

  it('copies the report as an image and says what is missing', async () => {
    const bench = Workbench.withCapture();
    bench.report.useFicha(marta);

    await bench.report.copyAsync();

    expect(bench.clipboard.image).not.toBeNull();
    expect(bench.clipboard.imageName).toBe('Informe TI Marta Ibáñez Cano #ZT4R.png');
    expect(bench.report.feedback).toBe(
      'Informe copiado, pero le falta el agente resolutor, el ticket y la coincidencia. Pégalo con Ctrl+V.',
    );
    expect(bench.main.statusKind).toBe(StatusKind.Warning);
  });

  it('a complete report is copied without warnings', async () => {
    const bench = Workbench.withCapture();
    complete(bench);

    await bench.report.copyAsync();

    expect(bench.report.feedback).toBe('Informe copiado como imagen. Pégalo con Ctrl+V donde lo entregues.');
    expect(bench.main.statusKind).toBe(StatusKind.Success);
  });

  it('downloads the image when the browser does not let it copy, and says so', async () => {
    const bench = Workbench.withCapture();
    bench.report.useFicha(marta);
    bench.report.ticket = '4821';
    bench.clipboard.outcome = 'downloaded';

    await bench.report.copyAsync();

    expect(bench.report.feedback).toBe(
      'El navegador no ha dejado copiar el informe: lo he descargado en PNG. Le falta el agente resolutor y la coincidencia.',
    );
    expect(bench.main.statusKind).toBe(StatusKind.Warning);
    expect(bench.report.hasPendingEdits).toBe(false);
  });

  it('saves the png it renders with its suggested name', async () => {
    const bench = Workbench.withCapture();
    complete(bench);

    expect(await bench.report.savePngAsync()).toBe(true);

    const [file] = bench.dialogs.saved[0];
    expect(file.name).toBe('Informe TI Marta Ibáñez Cano #ZT4R.png');
    expect(bench.report.feedback).toBe('PNG guardado: Informe TI Marta Ibáñez Cano #ZT4R.png');
    expect(CaptureSource.sizeOf(new Uint8Array(await file.blob.arrayBuffer()))).toEqual({ width: 8, height: 8 });
  });

  it('saves the pdf it makes from the png', async () => {
    const bench = Workbench.withCapture();
    complete(bench);

    await bench.report.savePdfAsync();

    const [file] = bench.dialogs.saved[0];
    expect(bench.report.feedback).toBe('PDF guardado: Informe TI Marta Ibáñez Cano #ZT4R.pdf');
    expect(Buffer.from(await file.blob.arrayBuffer()).toString('latin1', 0, 5)).toBe('%PDF-');
  });

  it('warns when the saved report lacks data', async () => {
    const bench = Workbench.withCapture();
    bench.report.useFicha(marta);
    bench.report.agent = 'Ana Ruiz [1234]';

    await bench.report.savePdfAsync();

    expect(bench.report.feedback).toBe('PDF guardado, pero le falta el ticket y la coincidencia.');
    expect(bench.main.statusKind).toBe(StatusKind.Warning);
  });

  it('closing the save picker changes nothing', async () => {
    const bench = Workbench.withCapture();
    complete(bench);
    const feedback = bench.report.feedback;
    bench.dialogs.save = () => false;

    expect(await bench.report.savePdfAsync()).toBe(false);

    expect(bench.report.feedback).toBe(feedback);
    expect(bench.report.hasPendingEdits).toBe(true);
  });

  // El navegador solo abre el selector nada más hacer clic: dibujar la hoja antes puede agotar ese plazo.
  it('asks where to save before drawing the report, and draws nothing if the picker is closed', async () => {
    const bench = Workbench.withCapture();
    complete(bench);
    const render = bench.render;
    let drawn = 0;
    bench.render = (document) => {
      drawn++;
      return render(document);
    };
    let drawnWhenAsked = -1;
    bench.dialogs.save = () => {
      drawnWhenAsked = drawn;
      return true;
    };

    await bench.report.savePdfAsync();
    expect([drawnWhenAsked, drawn]).toEqual([0, 1]);

    bench.dialogs.save = () => false;
    await bench.report.savePngAsync();
    expect(drawn).toBe(1);
  });

  it('says the name the file got in the save picker', async () => {
    const bench = Workbench.withCapture();
    complete(bench);
    bench.dialogs.rename = 'caso-4821.pdf';

    await bench.report.savePdfAsync();

    expect(bench.dialogs.saved[0].map((file) => file.name)).toEqual(['caso-4821.pdf']);
    expect(bench.report.feedback).toBe('PDF guardado: caso-4821.pdf');
    expect(bench.main.status).toBe('PDF guardado: caso-4821.pdf');
  });

  it('if drawing fails once the file is picked, it says the file was left empty', async () => {
    const bench = Workbench.withCapture();
    complete(bench);
    bench.dialogs.rename = 'caso-4821.pdf';
    bench.render = () => Promise.reject(new Error('sin memoria'));

    expect(await bench.report.savePdfAsync()).toBe(false);

    expect(bench.main.status).toBe('No he podido guardar el PDF en «caso-4821.pdf», que se ha quedado vacío: sin memoria');
    expect(bench.main.statusKind).toBe(StatusKind.Error);
  });

  it('while it is being saved, a second click or a copy starts nothing', async () => {
    const bench = Workbench.withCapture();
    complete(bench);

    const saving = bench.report.savePdfAsync();
    expect(bench.report.isBusy).toBe(true);
    expect(await bench.report.savePngAsync()).toBe(false);
    await bench.report.copyAsync();

    expect(await saving).toBe(true);
    expect(bench.report.isBusy).toBe(false);
    expect(bench.dialogs.saved).toHaveLength(1);
    expect(bench.clipboard.image).toBeNull();
  });

  it('while it is being copied, saving it starts nothing', async () => {
    const bench = Workbench.withCapture();
    complete(bench);

    const copying = bench.report.copyAsync();
    expect(await bench.report.savePdfAsync()).toBe(false);
    await copying;

    expect(bench.clipboard.image).not.toBeNull();
    expect(bench.dialogs.saved).toEqual([]);
    expect(bench.report.isBusy).toBe(false);
  });

  it('takes the photo of the ficha from the capture', async () => {
    const bench = Workbench.withCapture();

    await bench.readSampleAsync();

    expect(bench.report.hasPhoto).toBe(true);
    expect(bench.report.photo!.width).toBeGreaterThanOrEqual(150);
    expect(bench.report.photo!.width).toBeLessThanOrEqual(260);
  });

  it('keeps the whole photo when it is taller than wide', async () => {
    const bench = Workbench.withCapture();

    await bench.readSampleAsync(310);

    expect([bench.report.photo!.width, bench.report.photo!.height]).toEqual([230, 310]);
  });

  it('asks for what is missing and waits if it is left for later', async () => {
    const bench = Workbench.withCapture();
    await bench.readSampleAsync();
    bench.dialogs.fill = () => false;

    await bench.report.copyAsync();

    expect(bench.clipboard.image).toBeNull();
    expect(bench.dialogs.asked).toHaveLength(1);
    const [asked] = bench.dialogs.asked;
    expect(filling.labels(asked)).toEqual(['Agente resolutor', 'Solicitante', 'Ticket', 'Coincidencia (%)']);
    expect(asked.accept).toBe('Generar el informe');
    expect(bench.report.feedback).toBe('El informe se generará cuando tenga todos los datos.');
    expect(bench.main.statusKind).toBe(StatusKind.Info);
  });

  it('copies once the missing data is filled in', async () => {
    const bench = Workbench.withCapture();
    await bench.readSampleAsync();
    bench.report.agent = 'Ana Ruiz [1234]';
    bench.report.requester = 'Luis Vega';
    bench.dialogs.fill = (missing) => {
      expect(filling.labels(missing)).toEqual(['Ticket', 'Coincidencia (%)']);
      filling.text(missing, 'Ticket').value = ' 4821 ';
      filling.text(missing, 'Coincidencia (%)').value = '97';
      return true;
    };

    await bench.report.copyAsync();

    expect(bench.clipboard.image).not.toBeNull();
    expect(bench.report.ticket).toBe('4821');
    expect(bench.report.match).toBe('97');
    expect(bench.report.feedback).toBe('Informe copiado como imagen. Pégalo con Ctrl+V donde lo entregues.');
  });

  it('dates the report with the time it is generated', async () => {
    const bench = Workbench.withCapture();
    bench.report.useFicha(marta);

    await bench.report.copyAsync();

    expect(bench.report.date.value).toMatch(/^\d{2}\/\d{2}\/\d{4} \d{2}:\d{2} UTC$/);
    expect(bench.report.date.value.slice(0, 10)).toBe(TiReport.date(new Date()).slice(0, 10));
  });

  it('hides the photo when the ficha does not load it', async () => {
    const bench = Workbench.withCapture();
    await bench.readSampleAsync();

    bench.main.photoMissing = true;

    expect(bench.report.hasPhoto).toBe(false);
    expect(bench.report.toSheetData().photo).toBeNull();
  });

  it('accepts another photo and rejects what is not an image', async () => {
    const bench = Workbench.withCapture();

    await bench.report.usePhotoAsync(samplePhoto);
    expect(bench.report.hasPhoto).toBe(true);
    expect(bench.report.feedback).toBe('Foto cambiada.');

    await bench.report.usePhotoAsync(async () => new Blob([new Uint8Array([1, 2, 3, 4])]));
    expect(bench.main.statusKind).toBe(StatusKind.Error);
    expect(bench.report.feedback).toBe('Esa imagen no se puede usar como foto. Prueba con un PNG o un JPG.');
    expect(bench.report.hasPhoto).toBe(true);
  });

  it('knows when something typed has not gone out yet', async () => {
    const report = Workbench.withCapture().report;
    let edits = 0;
    report.edited.add(() => edits++);
    report.useFicha(marta);
    report.useCapture(sampleCapture(), null);
    expect(report.hasPendingEdits).toBe(false);
    expect(edits).toBe(0);

    report.ticket = '4821';
    expect(report.hasPendingEdits).toBe(true);
    expect(edits).toBe(1);

    await report.copyAsync();
    expect(report.hasPendingEdits).toBe(false);

    report.observations.value = 'Notas a mano.';
    expect(report.hasPendingEdits).toBe(true);

    await report.savePngAsync();
    expect(report.hasPendingEdits).toBe(false);

    await report.usePhotoAsync(samplePhoto);
    expect(report.hasPendingEdits).toBe(true);

    report.clear();
    expect(report.hasPendingEdits).toBe(false);
  });

  it('what another capture forgets is not something typed', async () => {
    const bench = Workbench.withCapture();
    await bench.readSampleAsync();
    bench.report.ticket = '4821';
    bench.report.match = '97';
    bench.report.rolesLink = 'https://ejemplo.test/roles';
    await bench.report.copyAsync();

    await bench.readSampleAsync();

    expect(bench.report.match).toBe('');
    expect(bench.report.rolesLink).toBe('');
    expect(bench.report.hasPendingEdits).toBe(false);
  });

  it('a copy that fails leaves the work pending', async () => {
    const bench = Workbench.withCapture();
    bench.report.ticket = '4821';
    bench.clipboard.busy = true;

    await bench.report.copyAsync();

    expect(bench.report.hasPendingEdits).toBe(true);
    expect(bench.main.statusKind).toBe(StatusKind.Error);
    expect(bench.report.feedback).toMatch(/^No he podido copiar la imagen: /);
  });

  it('who signs is remembered and is not work of the case', () => {
    const report = Workbench.withCapture().report;

    report.agent = 'Ana Ruiz [1234]';
    report.requester = 'Luis Vega';

    expect(report.hasPendingEdits).toBe(false);
  });

  it('clearing brings back the hint of its window', async () => {
    const report = Workbench.withCapture().report;
    const hint = report.feedback;
    await report.copyAsync();
    expect(report.feedback).not.toBe(hint);

    report.clear();

    expect(report.feedback).toBe(hint);
  });
});
