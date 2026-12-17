import { describe, expect, it } from 'vitest';
import { PenalCode } from '../../core/penal/penalCode';
import { ChargeSelection } from './chargeSelection';
import { ChargesDatum } from './chargesDatum';
import { MissingDataViewModel } from './missingDataViewModel';
import { TextDatum } from './textDatum';

const text = (label: string) => new TextDatum(label, '', '', () => {});

describe('MissingDataViewModel', () => {
  it('knows when everything is filled in', () => {
    const ticket = text('Ticket');
    const match = text('Coincidencia (%)');
    const dialog = MissingDataViewModel.forReport([ticket, match]);
    const changes: string[] = [];
    dialog.subscribe((property) => changes.push(property));
    expect(dialog.isComplete).toBe(false);

    ticket.value = '4821';
    match.value = '   ';
    expect(dialog.isComplete).toBe(false);

    match.value = '97';
    expect(dialog.isComplete).toBe(true);
    expect(changes).toContain('isComplete');
  });

  it('says what the report lacks and what will be generated', () => {
    const one = MissingDataViewModel.forReport([text('Ticket')]);
    const two = MissingDataViewModel.forReport([text('Ticket'), text('Coincidencia (%)')]);

    expect(one.windowTitle).toBe('Datos del informe');
    expect(one.title).toBe('Al informe le falta un dato');
    expect(one.subtitle).toBe('Rellénalo y genero el informe. Lo demás ya está puesto.');
    expect(one.accept).toBe('Generar el informe');
    expect(two.title).toBe('Al informe le faltan 2 datos');
    expect(two.subtitle).toBe('Rellénalos y genero el informe. Lo demás ya está puesto.');
  });

  it('says it for the request and for both documents too', () => {
    const request = MissingDataViewModel.forWarrant([text('Número de causa')]);
    const both = MissingDataViewModel.forBoth([text('Ticket'), text('Número de causa')]);

    expect(request.windowTitle).toBe('Datos de la solicitud');
    expect(request.title).toBe('A la solicitud le falta un dato');
    expect(request.subtitle).toBe('Rellénalo y genero la solicitud. Lo demás ya está puesto.');
    expect(request.accept).toBe('Generar la solicitud');
    expect(both.windowTitle).toBe('Datos de los documentos');
    expect(both.title).toBe('A los documentos les faltan 2 datos');
    expect(both.subtitle).toBe('Rellénalos y genero los dos documentos. Lo demás ya está puesto.');
    expect(both.accept).toBe('Generar los dos documentos');
  });

  it('nothing reaches the documents until it is applied', () => {
    const written: string[] = [];
    const ticket = new TextDatum('Ticket', '', '', (value) => written.push(value));
    const dialog = MissingDataViewModel.forReport([ticket]);

    ticket.value = '  4821 ';
    expect(written).toEqual([]);

    dialog.apply();
    expect(written).toEqual(['4821']);
  });

  it('charges are chosen on a copy until they are applied', () => {
    const target = new ChargeSelection();
    const datum = new ChargesDatum('Delitos', target);
    const dialog = MissingDataViewModel.forWarrant([datum]);
    expect(dialog.isComplete).toBe(false);

    datum.charges.add(PenalCode.find('8.7')!);
    expect(dialog.isComplete).toBe(true);
    expect(target.chosen).toEqual([]);

    dialog.apply();

    expect(target.chosen).toHaveLength(1);
    const [applied] = target.chosen;
    expect(applied.article).toBe(PenalCode.find('8.7')!.citation);
    expect(applied).not.toBe(datum.charges.chosen[0]);
  });

  it('a blank row is not a charge yet', () => {
    const datum = new ChargesDatum('Delitos', new ChargeSelection());
    const changes: string[] = [];
    datum.subscribe((property) => changes.push(property));

    datum.charges.addByHand();
    expect(datum.isFilled).toBe(false);

    datum.charges.chosen[0].name = 'Delito que el código aún no trae';
    expect(datum.isFilled).toBe(true);
    expect(changes).toContain('isFilled');
  });

  it('starts from the charges already chosen', () => {
    const target = new ChargeSelection();
    target.addByHand();
    target.chosen[0].name = 'Delito escrito a mano';

    const datum = new ChargesDatum('Delitos', target);
    datum.charges.chosen[0].name = 'Otro nombre';

    expect(target.chosen[0].name).toBe('Delito escrito a mano');
  });
});
