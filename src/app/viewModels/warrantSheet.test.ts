import { describe, expect, it } from 'vitest';
import { WarrantRequest } from '../../core/informes/warrantRequest';
import { PenalCode } from '../../core/penal/penalCode';
import { Workbench } from '../testing/workbench';
import { ChargeViewModel } from './chargeViewModel';

const article = (number: string) => PenalCode.find(number)!;
const request = () => Workbench.withCapture().warrant;

describe('Warrant sheet', () => {
  it('gives each evidence its heading and whether it can be removed', async () => {
    const warrant = request();
    await warrant.addEvidenceCommand.execute();

    expect(warrant.toSheetData().evidence.map(({ heading, canRemove }) => ({ heading, canRemove }))).toEqual([
      { heading: WarrantRequest.recognitionKind, canRemove: false },
      { heading: 'Prueba 2', canRemove: true },
    ]);

    warrant.edit('evidence.1.kind', 'Testimonios');

    const data = warrant.toSheetData();
    expect(data.evidence[1]).toMatchObject({ kind: 'Testimonios', heading: 'Testimonios', canRemove: true });
    expect(data.evidenceKinds.find((kind) => kind.name === 'Testimonios')?.isChecked).toBe(true);
  });

  it('keeps the evidence up to date when a kind is ticked on the sheet', () => {
    const warrant = request();
    const index = WarrantRequest.evidenceKinds.indexOf('Video de identificación');

    warrant.edit(`evidenceKinds.${index}.isChecked`, 'true');

    let data = warrant.toSheetData();
    expect(data.evidenceKinds[index]).toEqual({ name: 'Video de identificación', isChecked: true });
    expect(data.evidence.map((item) => item.heading)).toEqual([WarrantRequest.recognitionKind, 'Video de identificación']);

    warrant.edit(`evidenceKinds.${index}.isChecked`, 'false');

    data = warrant.toSheetData();
    expect(data.evidenceKinds[index].isChecked).toBe(false);
    expect(data.evidence).toHaveLength(1);
  });

  it('gives the charges with their number and the severities to choose from', () => {
    const warrant = request();
    warrant.charges.add(article('8.7'));
    warrant.charges.add(article('9.2'));

    warrant.edit('charges.1.severity', 'Leve');

    const data = warrant.toSheetData();
    expect(data.charges.map((charge) => charge.number)).toEqual([1, 2]);
    expect(data.charges[0]).toMatchObject({ article: 'Código Penal, Art. 8.7', severity: 'Federal' });
    expect(data.charges[1].severity).toBe('Leve');
    expect(data.severities).toEqual(ChargeViewModel.severities);
  });

  it('takes the texts, the checkboxes and the buttons of the sheet', () => {
    const warrant = request();
    warrant.charges.add(article('8.7'));

    warrant.edit('caseNumber', 'SADJ-2026-0101');
    warrant.edit('fullName', 'Marta I. Cano');
    warrant.edit('homeSearch', 'true');
    warrant.edit('detention', 'false');
    warrant.edit('prosecutor', 'Elena Soto');
    warrant.command('addEvidence');
    warrant.edit('evidence.1.description', 'Grabación de la cámara corporal.');
    warrant.command('charges.remove', 0);

    const data = warrant.toSheetData();
    expect(data).toMatchObject({
      caseNumber: 'SADJ-2026-0101',
      fullName: 'Marta I. Cano',
      homeSearch: true,
      detention: false,
      prosecutor: 'Elena Soto',
      needsProsecutor: false,
      charges: [],
    });
    expect(data.evidence[1].description).toBe('Grabación de la cámara corporal.');
    expect(warrant.needsCorroboration).toBe(false);

    warrant.command('removeEvidence', 1);
    warrant.command('removeEvidence', 0);

    expect(warrant.toSheetData().evidence.map((item) => item.heading)).toEqual([WarrantRequest.recognitionKind]);
  });
});
