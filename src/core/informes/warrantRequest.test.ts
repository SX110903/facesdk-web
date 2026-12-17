import { describe, expect, it } from 'vitest';
import { WarrantRequest } from './warrantRequest';

describe('WarrantRequest', () => {
  it('the recognition is cited as a similarity with its ticket and date', () => {
    const summary = WarrantRequest.recognitionSummary(
      'Extraordinario / 0147',
      '11/12/2026 18:05 UTC',
      '97',
      'Dario Fuentes',
      '#PLMX',
    );

    expect(summary).toBe(
      'Informe Técnico TI de reconocimiento facial, ticket Extraordinario / 0147, del 11/12/2026 18:05 UTC: ' +
        'similitud del 97 % con la Ficha Gubernamental del MDC de Dario Fuentes, #PLMX. Se adjunta.',
    );
  });

  it.each(['97', '97%', ' 97 % '])('the percentage reads the same however it was typed (%j)', (match) => {
    expect(WarrantRequest.recognitionSummary('T', 'F', match, 'N', '#C')).toContain('similitud del 97 % con');
  });

  it('what is not known yet shows as a gap to fill', () => {
    const summary = WarrantRequest.recognitionSummary('', '', '', '', '');

    expect(summary).toContain('ticket [ticket]');
    expect(summary).toContain('del [fecha]');
    expect(summary).toContain('[coincidencia] %');
    expect(summary).toContain('de [nombre], [código]');
  });

  it('the sign date is the utc day', () => {
    expect(WarrantRequest.signDate(new Date('2026-12-11T23:30:00-05:00'))).toBe('12/12/2026');
  });

  it('starts from the same values as the web form', () => {
    expect(WarrantRequest.court).toBe('Los Santos Courts - Tribunal de Justicia');
    expect(WarrantRequest.legalBasis).toMatch(/^Art\. 28 de la Constitución de San Andreas/);
    expect(WarrantRequest.evidenceKinds).toHaveLength(6);
    expect(WarrantRequest.evidenceKinds).not.toContain(WarrantRequest.recognitionKind);
  });
});
