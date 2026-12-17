import { describe, expect, it } from 'vitest';
import { Ficha, Sex } from '../fichas/ficha';
import { TiReport } from './tiReport';

const dario = new Ficha({
  name: 'Dario Fuentes',
  code: '#PLMX',
  sex: Sex.Male,
  age: 21,
  ethnicity: 'Caucásica',
  residence: 'Adams',
  activeByC: 0,
  bolos: 1,
  arrests: 6,
});

describe('TiReport', () => {
  it('splits the name like the web form', () => {
    expect(TiReport.firstName(dario)).toBe('Dario');
    expect(TiReport.lastName(dario)).toBe('Fuentes');
  });

  it('keeps compound surnames together', () => {
    const ana = dario.with({ name: 'Ana de la Vega' });

    expect(TiReport.firstName(ana)).toBe('Ana');
    expect(TiReport.lastName(ana)).toBe('de la Vega');
  });

  it('a single name has no surname', () => {
    expect(TiReport.lastName(dario.with({ name: 'Dario' }))).toBe('');
  });

  it('captions the photo with name and code', () => {
    expect(TiReport.caption(dario)).toBe('Dario Fuentes #PLMX');
  });

  it('describes the ficha in the observations', () => {
    expect(TiReport.observations(dario)).toMatch(
      /^Ficha Gubernamental del MDC: Dario Fuentes, #PLMX, masculino, 21 años, caucásica, residencia Adams\. Constan 0 ByC activos, 1 BOLO y 6 arrestos\./,
    );
  });

  it('marks what the ficha did not say', () => {
    expect(TiReport.observations(dario.with({ arrests: null }))).toContain('[?] arrestos');
  });

  it('dates the report in utc', () => {
    // Las 00:30 del 11 en Madrid siguen siendo el día 10 en UTC.
    const madrid = new Date('2026-12-11T00:30:00+01:00');

    expect(TiReport.date(madrid)).toBe('10/12/2026 23:30 UTC');
  });
});
