import { describe, expect, it } from 'vitest';
import { Ficha, Sex } from '../../core/fichas/ficha';
import { WarrantRequest } from '../../core/informes/warrantRequest';
import { PenalCode } from '../../core/penal/penalCode';
import { filling, Workbench } from '../testing/workbench';
import { MissingDataViewModel } from './missingDataViewModel';
import { StatusKind } from './statusKind';

const marta = new Ficha({
  name: 'Marta Ibáñez Cano',
  code: '#ZT4R',
  sex: Sex.Female,
  age: 31,
  ethnicity: 'Caucásica',
  residence: 'Vinewood',
});

const article = (number: string) => PenalCode.find(number)!;

function withMarta(): Workbench {
  const bench = Workbench.withCapture();
  bench.report.useFicha(marta);
  bench.warrant.useFicha(marta);
  return bench;
}

describe('WarrantRequestViewModel', () => {
  it('starts like the web form', () => {
    const warrant = Workbench.withCapture().warrant;

    expect(warrant.title).toBe('Solicitud de Orden de Busca y Captura');
    expect(warrant.legalBasis).toBe(WarrantRequest.legalBasis);
    expect(warrant.court).toBe(WarrantRequest.court);
    expect(warrant.signPlace).toBe(WarrantRequest.signPlace);
    expect(warrant.prosecutor).toBe('');
    expect(warrant.needsProsecutor).toBe(true);
    expect(warrant.detention).toBe(true);
    expect(warrant.homeSearch).toBe(false);
    expect(warrant.alerts).toBe(false);
    expect(warrant.charges.chosen).toEqual([]);
    expect(warrant.date.value).toBe(WarrantRequest.signDate(new Date()));
    expect(warrant.signDate.value).toBe(warrant.date.value);
    expect(warrant.evidenceKinds.map((kind) => kind.name)).toEqual(WarrantRequest.evidenceKinds);
  });

  it('takes the person from the report so both documents agree', () => {
    const bench = withMarta();

    expect(bench.warrant.fullName.value).toBe('Marta Ibáñez Cano');
    expect(bench.warrant.identification.value).toBe('#ZT4R');
    expect(bench.warrant.lastAddress.value).toBe('Vinewood');

    bench.report.lastName.value = 'Ibáñez';
    bench.report.id.value = '#ZT4X';

    expect(bench.warrant.fullName.value).toBe('Marta Ibáñez');
    expect(bench.warrant.identification.value).toBe('#ZT4X');
    expect(bench.warrant.suggestedFileName('pdf')).toBe('Solicitud de Busca y Captura Marta Ibáñez #ZT4X.pdf');
  });

  // Lo pegado puede traer caracteres invisibles, y Chrome no deja crear en una carpeta un archivo que los lleve.
  it('the file name leaves out invisible characters pasted with the name or the code', () => {
    const bench = withMarta();

    bench.report.id.value = '#ZT\u200B4\uFFFER';
    bench.warrant.fullName.value = '\uFEFFMarta\u00AD Ibáñez\u200E Cano\u0085\uFDD0';

    expect(bench.warrant.suggestedFileName('pdf')).toBe('Solicitud de Busca y Captura Marta Ibáñez Cano #ZT4R.pdf');
  });

  it('what is typed in the request stays until another capture', () => {
    const bench = withMarta();

    bench.warrant.fullName.value = 'Marta I. Cano';
    bench.warrant.lastAddress.value = 'Calle Alta 3, Vinewood';
    bench.report.firstName.value = 'Martina';
    bench.warrant.useFicha(marta.with({ residence: 'Mirror Park' }));

    expect(bench.warrant.fullName.value).toBe('Marta I. Cano');
    expect(bench.warrant.lastAddress.value).toBe('Calle Alta 3, Vinewood');
  });

  it('the first evidence is the report and follows it', async () => {
    const bench = Workbench.withCapture();
    bench.report.useFicha(marta);
    bench.report.ticket = 'Extraordinario / 0147';
    bench.report.match = '96';

    expect(bench.warrant.evidence).toHaveLength(1);
    const [evidence] = bench.warrant.evidence;
    expect(evidence.isRecognition).toBe(true);
    expect(evidence.canRemove).toBe(false);
    expect(evidence.number).toBe(1);
    expect(evidence.heading).toBe(WarrantRequest.recognitionKind);
    expect(evidence.description.value).toBe(
      WarrantRequest.recognitionSummary('Extraordinario / 0147', bench.report.date.value, '96', 'Marta Ibáñez Cano', '#ZT4R'),
    );

    await bench.warrant.removeEvidenceCommand.execute(evidence);

    expect(bench.warrant.evidence).toHaveLength(1);
  });

  it('ticking a kind adds an evidence to detail and unticking removes it', () => {
    const warrant = Workbench.withCapture().warrant;
    const video = warrant.evidenceKinds.find((kind) => kind.name === 'Video de identificación')!;
    const announced: string[] = [];
    video.subscribe((property) => announced.push(property));

    video.isChecked = true;

    expect(warrant.evidence).toHaveLength(2);
    expect(warrant.evidence[1].kind).toBe('Video de identificación');
    expect(warrant.evidence[1].number).toBe(2);
    expect(video.isChecked).toBe(true);
    expect(announced).toContain('isChecked');

    video.isChecked = false;

    expect(warrant.evidence).toHaveLength(1);
    expect(video.isChecked).toBe(false);
  });

  it('an evidence added by hand ticks its kind once chosen', async () => {
    const warrant = Workbench.withCapture().warrant;
    const testimonies = () => warrant.evidenceKinds.find((kind) => kind.name === 'Testimonios')!;

    await warrant.addEvidenceCommand.execute();
    const added = warrant.evidence[1];
    expect(added.heading).toBe('Prueba 2');
    expect(added.isBlank).toBe(true);

    added.kind = 'Testimonios';

    expect(added.heading).toBe('Testimonios');
    expect(testimonies().isChecked).toBe(true);

    await warrant.removeEvidenceCommand.execute(added);

    expect(warrant.evidence).toHaveLength(1);
    expect(testimonies().isChecked).toBe(false);
  });

  it('the recognition alone needs something else to back it', async () => {
    const warrant = Workbench.withCapture().warrant;
    const announced: string[] = [];
    warrant.subscribe((property) => announced.push(property));
    expect(warrant.needsCorroboration).toBe(true);

    await warrant.addEvidenceCommand.execute();
    expect(warrant.needsCorroboration).toBe(true);

    warrant.evidence[1].description.value = 'Grabación de la cámara corporal del agente.';

    expect(warrant.needsCorroboration).toBe(false);
    expect(announced).toContain('needsCorroboration');
  });

  it('another capture changes the person and keeps the case', async () => {
    const bench = Workbench.withCapture();
    await bench.readSampleAsync();
    const warrant = bench.warrant;
    warrant.caseNumber = 'SADJ-2026-0101';
    warrant.facts = 'Emboscada a dos agentes en Joshua Road.';
    warrant.charges.add(article('8.7'));
    warrant.alias = 'El Largo';
    warrant.fullName.value = 'Otro Nombre';
    warrant.evidenceKinds[1].isChecked = true;

    await bench.readSampleAsync();

    expect(warrant.caseNumber).toBe('SADJ-2026-0101');
    expect(warrant.facts).toBe('Emboscada a dos agentes en Joshua Road.');
    expect(warrant.charges.chosen).toHaveLength(1);
    expect(warrant.evidence).toHaveLength(2);
    expect(warrant.alias).toBe('');
    expect(warrant.fullName.value).toBe(bench.main.name.value);
    expect(warrant.identification.value).toBe(bench.main.code.value);
    expect(warrant.lastAddress.value).toBe(bench.main.residence.value);
  });

  it('clearing starts another case and keeps who signs', async () => {
    const bench = withMarta();
    const warrant = bench.warrant;
    warrant.prosecutor = 'Elena Soto';
    warrant.caseNumber = 'SADJ-2026-0101';
    warrant.facts = 'Hechos.';
    warrant.legalBasis = 'Otro fundamento';
    warrant.detention = false;
    warrant.homeSearch = true;
    warrant.alerts = true;
    warrant.date.value = '01/01/2026';
    warrant.charges.add(article('8.7'));
    await warrant.addEvidenceCommand.execute();
    warrant.evidence[0].link = 'https://ejemplo.test/informe';

    bench.report.clear();
    warrant.clear();

    expect(warrant.prosecutor).toBe('Elena Soto');
    expect(warrant.caseNumber).toBe('');
    expect(warrant.facts).toBe('');
    expect(warrant.legalBasis).toBe(WarrantRequest.legalBasis);
    expect(warrant.detention).toBe(true);
    expect(warrant.homeSearch).toBe(false);
    expect(warrant.alerts).toBe(false);
    expect(warrant.date.value).toBe(WarrantRequest.signDate(new Date()));
    expect(warrant.charges.chosen).toEqual([]);
    expect(warrant.evidence).toHaveLength(1);
    expect(warrant.evidence[0].link).toBe('');
    expect(warrant.fullName.value).toBe('');
    expect(warrant.identification.value).toBe('');
    expect(warrant.lastAddress.value).toBe('');
  });

  it('remembers the prosecutor, the court and the place', () => {
    const bench = Workbench.withCapture();

    bench.warrant.prosecutor = 'Elena Soto';
    bench.warrant.court = 'Tribunal de Paleto';
    bench.warrant.signPlace = 'Paleto Bay';

    const stored = bench.store.load();
    expect(stored.prosecutor).toBe('Elena Soto');
    expect(stored.court).toBe('Tribunal de Paleto');
    expect(stored.signPlace).toBe('Paleto Bay');
    expect(bench.warrant.needsProsecutor).toBe(false);
  });

  it('copying says what the request still lacks', async () => {
    const bench = Workbench.withCapture();
    bench.report.useFicha(marta);
    bench.warrant.prosecutor = 'Elena Soto';
    bench.warrant.caseNumber = 'SADJ-2026-0101';

    await bench.warrant.copyAsync();

    expect(bench.clipboard.image).not.toBeNull();
    expect(bench.warrant.feedback).toBe('Solicitud copiada, pero le falta el motivo y los delitos. Pégala con Ctrl+V.');
    expect(bench.main.statusKind).toBe(StatusKind.Warning);

    bench.warrant.facts = 'Hechos.';
    bench.warrant.charges.add(article('8.7'));
    await bench.warrant.copyAsync();

    expect(bench.warrant.feedback).toBe('Solicitud copiada como imagen. Pégala con Ctrl+V donde la entregues.');
    expect(bench.main.statusKind).toBe(StatusKind.Success);
  });

  it('the date is the day it is generated unless typed', async () => {
    const bench = Workbench.withCapture();
    bench.warrant.signDate.value = '01/01/2026';

    await bench.warrant.copyAsync();

    expect(bench.warrant.date.value).toBe(WarrantRequest.signDate(new Date()));
    expect(bench.warrant.signDate.value).toBe('01/01/2026');
  });

  it('lists what the request is missing in the order it is asked', async () => {
    const bench = Workbench.withCapture();
    expect(bench.main.missingWarrantData().map((datum) => datum.label)).toEqual([
      'Número de causa',
      'Fiscal solicitante',
      'Motivo y hechos',
      'Delitos',
      'Ticket',
      'Coincidencia (%)',
      'Nombre',
      'Código',
    ]);

    await bench.readSampleAsync();
    bench.warrant.prosecutor = 'Elena Soto';
    bench.report.ticket = '4821';

    expect(bench.main.missingWarrantData().map((datum) => datum.label)).toEqual([
      'Número de causa',
      'Motivo y hechos',
      'Delitos',
      'Coincidencia (%)',
    ]);
  });

  it('copying asks for what the request lacks and waits if it is left for later', async () => {
    const bench = Workbench.withCapture();
    await bench.readSampleAsync();
    bench.dialogs.fill = () => false;

    await bench.warrant.copyAsync();

    expect(bench.dialogs.asked).toHaveLength(1);
    const [asked] = bench.dialogs.asked;
    expect(asked.accept).toBe('Generar la solicitud');
    expect(filling.labels(asked)).toEqual([
      'Número de causa',
      'Fiscal solicitante',
      'Motivo y hechos',
      'Delitos',
      'Ticket',
      'Coincidencia (%)',
    ]);
    expect(bench.clipboard.image).toBeNull();
    expect(bench.warrant.feedback).toBe('La solicitud se generará cuando tenga todos los datos.');
    expect(bench.main.statusKind).toBe(StatusKind.Info);
  });

  it('copies once what it lacked is filled in', async () => {
    const bench = Workbench.withCapture();
    await bench.readSampleAsync();
    bench.report.ticket = '4821';
    bench.report.match = '97';
    bench.dialogs.fill = (missing) => {
      filling.text(missing, 'Número de causa').value = 'SADJ-2026-0101';
      filling.text(missing, 'Fiscal solicitante').value = 'Elena Soto';
      filling.text(missing, 'Motivo y hechos').value = 'Emboscada a dos agentes en Joshua Road.';
      filling.charges(missing).add(article('8.7'));
      return true;
    };

    await bench.warrant.copyAsync();

    expect(bench.clipboard.image).not.toBeNull();
    expect(bench.warrant.caseNumber).toBe('SADJ-2026-0101');
    expect(bench.store.load().prosecutor).toBe('Elena Soto');
    expect(bench.warrant.facts).toBe('Emboscada a dos agentes en Joshua Road.');
    expect(bench.warrant.charges.chosen).toHaveLength(1);
    expect(bench.warrant.feedback).toBe('Solicitud copiada como imagen. Pégala con Ctrl+V donde la entregues.');
  });

  it('the person asked for the request enters through the ficha', () => {
    const bench = Workbench.withCapture();
    const missing = MissingDataViewModel.forWarrant(bench.main.missingWarrantData());

    filling.text(missing, 'Nombre').value = 'Marta Ibáñez Cano';
    filling.text(missing, 'Código').value = 'zt4r';
    missing.apply();

    expect(bench.main.name.value).toBe('Marta Ibáñez Cano');
    expect(bench.report.firstName.value).toBe('Marta');
    expect(bench.report.id.value).toBe('#ZT4R');
    expect(bench.warrant.fullName.value).toBe('Marta Ibáñez Cano');
    expect(bench.warrant.identification.value).toBe('#ZT4R');
    expect(bench.warrant.agreesWithRecognition).toBe(true);
  });

  it('a name erased in the request is asked again and goes straight to it', async () => {
    const bench = Workbench.withCapture();
    await bench.readSampleAsync();
    bench.warrant.fullName.value = '';

    const missing = MissingDataViewModel.forWarrant(bench.main.missingWarrantData());
    expect(filling.labels(missing)).toContain('Nombre');
    expect(filling.labels(missing)).not.toContain('Código');

    filling.text(missing, 'Nombre').value = 'Iker Soto Ruiz';
    missing.apply();

    expect(bench.warrant.fullName.value).toBe('Iker Soto Ruiz');
    expect(bench.main.name.value).toBe('Iker Soto');
  });

  it('notices when it stops naming the person of the report', async () => {
    const bench = Workbench.withCapture();
    await bench.readSampleAsync();
    const warrant = bench.warrant;
    const announced: string[] = [];
    warrant.subscribe((property) => announced.push(property));
    expect(warrant.agreesWithRecognition).toBe(true);
    expect(warrant.person).toBe('Iker Soto #KQRT');
    expect(warrant.recognitionPerson).toBe('Iker Soto #KQRT');

    warrant.fullName.value = 'Iker Sotelo';

    expect(warrant.agreesWithRecognition).toBe(false);
    expect(warrant.person).toBe('Iker Sotelo #KQRT');
    expect(announced).toContain('agreesWithRecognition');

    warrant.fullName.value = 'IKER SOTO';
    expect(warrant.agreesWithRecognition).toBe(true);

    announced.length = 0;
    bench.report.id.value = '#KQRX';

    expect(warrant.agreesWithRecognition).toBe(true);
    expect(warrant.identification.value).toBe('#KQRX');
    expect(announced).toContain('recognitionPerson');
  });

  it('another capture makes both documents agree again', async () => {
    const bench = Workbench.withCapture();
    await bench.readSampleAsync();
    bench.warrant.identification.value = '#OTRO';
    expect(bench.warrant.agreesWithRecognition).toBe(false);

    await bench.readSampleAsync();

    expect(bench.warrant.agreesWithRecognition).toBe(true);
  });

  it('knows when something typed has not gone out yet', async () => {
    const warrant = Workbench.withCapture().warrant;
    let edits = 0;
    warrant.edited.add(() => edits++);
    expect(warrant.hasPendingEdits).toBe(false);

    warrant.caseNumber = 'SADJ-2026-0101';
    expect(warrant.hasPendingEdits).toBe(true);
    expect(edits).toBe(1);

    await warrant.copyAsync();
    expect(warrant.hasPendingEdits).toBe(false);

    warrant.charges.add(article('8.7'));
    expect(warrant.hasPendingEdits).toBe(true);

    await warrant.savePdfAsync();
    expect(warrant.hasPendingEdits).toBe(false);

    warrant.evidenceKinds[0].isChecked = true;
    expect(warrant.hasPendingEdits).toBe(true);

    await warrant.copyAsync();
    warrant.evidence[1].link = 'https://ejemplo.test/foto';
    expect(warrant.hasPendingEdits).toBe(true);

    await warrant.copyAsync();
    warrant.lastAddress.value = 'Calle Alta 3, Vinewood';
    expect(warrant.hasPendingEdits).toBe(true);

    warrant.clear();
    expect(warrant.hasPendingEdits).toBe(false);
  });

  it('what comes from the ficha is not something typed', async () => {
    const bench = Workbench.withCapture();

    await bench.readSampleAsync();
    bench.report.ticket = '4821';
    await bench.report.copyAsync();
    await bench.readSampleAsync();

    expect(bench.warrant.hasPendingEdits).toBe(false);
    expect(bench.report.hasPendingEdits).toBe(false);
  });

  it('what another capture forgets is not something typed either', async () => {
    const bench = Workbench.withCapture();
    await bench.readSampleAsync();
    bench.warrant.alias = 'El Largo';
    bench.warrant.birthDate = '04/02/1999';
    bench.warrant.nationality = 'Estadounidense';
    await bench.warrant.copyAsync();

    await bench.readSampleAsync();

    expect(bench.warrant.alias).toBe('');
    expect(bench.warrant.hasPendingEdits).toBe(false);
  });
});
