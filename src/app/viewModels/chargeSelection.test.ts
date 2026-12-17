import { describe, expect, it } from 'vitest';
import { PenalCode } from '../../core/penal/penalCode';
import { ChargeSelection } from './chargeSelection';
import { ChargeViewModel } from './chargeViewModel';

const article = (number: string) => PenalCode.find(number)!;

function searching(text: string): ChargeSelection {
  const charges = new ChargeSelection();
  charges.search = text;
  return charges;
}

describe('ChargeSelection', () => {
  it('typing offers articles of the penal code', () => {
    const charges = searching('tentativa de asesinato');

    expect(charges.hasMatches).toBe(true);
    expect(charges.nothingFound).toBe(false);
    expect(charges.matches.length).toBeGreaterThanOrEqual(1);
    expect(charges.matches.length).toBeLessThanOrEqual(6);
    expect(charges.matches.map((match) => match.number)).toContain('8.7');
  });

  it('choosing an article fills the row like the request cites it', () => {
    const charges = searching('8.7');

    charges.addFirstMatch();

    expect(charges.chosen).toHaveLength(1);
    const [charge] = charges.chosen;
    expect(charge.number).toBe(1);
    expect(charge.article).toBe('Código Penal, Art. 8.7');
    expect(charge.name).toBe('Tentativa de Asesinato a un funcionario público');
    expect(charge.severity).toBe('Federal');
    expect(charges.search).toBe('');
    expect(charges.hasAny).toBe(true);
  });

  it('an article already chosen is not offered or added again', () => {
    const charges = new ChargeSelection();
    charges.add(article('9.2'));

    charges.search = '9.2';
    charges.add(article('9.2'));

    expect(charges.chosen).toHaveLength(1);
    expect(charges.matches.map((match) => match.number)).not.toContain('9.2');
  });

  it('rows are numbered in order and renumbered when one goes', () => {
    const charges = new ChargeSelection();
    charges.add(article('8.7'));
    charges.add(article('9.2'));
    charges.add(article('2.16'));

    charges.remove(charges.chosen[0]);

    expect(charges.chosen.map((charge) => charge.number)).toEqual([1, 2]);
    expect(charges.chosen[0].article).toBe('Código Penal, Art. 9.2');
  });

  it('what the code does not carry can be written by hand', () => {
    const charges = searching('  Delito recién aprobado  ');
    expect(charges.nothingFound).toBe(true);

    charges.addByHand();

    expect(charges.chosen).toHaveLength(1);
    expect(charges.chosen[0].name).toBe('Delito recién aprobado');
    expect(charges.chosen[0].article).toBe('');
    expect(charges.hasAny).toBe(true);
  });

  it('a blank row is not a charge until something is written', () => {
    const charges = new ChargeSelection();
    let announced = 0;
    charges.changed.add(() => announced++);

    charges.addByHand();
    expect(charges.hasAny).toBe(false);

    charges.chosen[0].name = 'Robo';
    expect(charges.hasAny).toBe(true);
    expect(announced).toBe(2);
  });

  it('copies the charges of another selection without sharing them', () => {
    const asked = new ChargeSelection();
    asked.add(article('8.7'));
    const charges = new ChargeSelection();
    charges.add(article('1.1'));

    charges.copyFrom(asked);
    asked.chosen[0].name = 'Otro';

    expect(charges.chosen).toHaveLength(1);
    expect(charges.chosen[0].name).toBe('Tentativa de Asesinato a un funcionario público');
  });

  it('clearing leaves nothing chosen or typed', () => {
    const charges = new ChargeSelection();
    charges.add(article('8.7'));
    charges.search = 'robo';

    charges.clear();

    expect(charges.chosen).toEqual([]);
    expect(charges.search).toBe('');
    expect(charges.hasAny).toBe(false);
  });

  it('the severities are the ones of the penal code', () => {
    expect(ChargeViewModel.severities).toEqual(['Leve', 'Moderado', 'Grave', 'Federal']);
  });

  it('several numbers at once are offered together and Enter adds them all in order', () => {
    const charges = searching('8.7, 8.21, 8.14');

    expect(charges.matches.map((match) => match.number)).toEqual(['8.7', '8.21', '8.14']);
    charges.addFirstMatch();

    expect(charges.chosen.map((charge) => charge.article)).toEqual([
      'Código Penal, Art. 8.7',
      'Código Penal, Art. 8.21',
      'Código Penal, Art. 8.14',
    ]);
    expect(charges.chosen.map((charge) => charge.number)).toEqual([1, 2, 3]);
    expect(charges.search).toBe('');
  });

  it('of several numbers, the ones already chosen are skipped and the unknown ones stay typed', () => {
    const charges = new ChargeSelection();
    charges.add(article('8.7'));
    charges.search = '8.7, 99.1, 8.21';

    charges.addFirstMatch();

    expect(charges.chosen.map((charge) => charge.article)).toEqual(['Código Penal, Art. 8.7', 'Código Penal, Art. 8.21']);
    expect(charges.search).toBe('99.1');
    expect(charges.nothingFound).toBe(true);
  });

  it('shooting at officers shows the cases, and one click adds the articles of a case', () => {
    const charges = searching('robo');
    expect(charges.officerCases).toEqual([]);

    charges.search = '8.7';
    expect(charges.officerCases.length).toBe(4);

    const [, hospital] = charges.officerCases;
    charges.addCase(hospital!);

    expect(charges.chosen.map((charge) => charge.article)).toEqual(['Código Penal, Art. 8.14', 'Código Penal, Art. 8.6']);
    expect(charges.search).toBe('');
    // Ya elegidos, los casos siguen a la vista para comprobarlos.
    expect(charges.officerCases.length).toBe(4);
  });

  it('a charge knows its article even when the citation is retouched by hand', () => {
    const charge = new ChargeViewModel('', '', '');
    expect(charge.reference).toBeNull();

    charge.article = 'Código Penal, artículo 8.21';
    expect(charge.reference?.number).toBe('8.21');
    expect(charge.reference?.note).toBe('El funcionario está en el suelo y lo rematan.');
  });
});
