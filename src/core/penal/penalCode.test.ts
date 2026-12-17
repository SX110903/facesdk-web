import { describe, expect, it } from 'vitest';
import { Severity } from './penalArticle';
import { PenalCode } from './penalCode';

const numbers = (text: string, limit: number) => PenalCode.search(text, limit).map((article) => article.number);

describe('PenalCode', () => {
  it('carries every article of the public table', () => {
    const articles = PenalCode.articles;

    expect(articles).toHaveLength(153);
    expect(new Set(articles.map((article) => article.number)).size).toBe(153);
    for (const article of articles) {
      expect(article.number).toMatch(/^\d\.\d{1,2}$/);
      expect(article.name.trim()).not.toBe('');
      expect(article.name.trim()).toBe(article.name);
      expect(article.fine).toMatch(/^(\$\d{1,3}(,\d{3})*|—)$/);
      expect(article.jail).toMatch(/^(\d+|—)$/);
      expect(article.description).not.toBe('');
      expect(article.description.trim()).toBe(article.description);
    }
  });

  it('keeps what each article says, line by line as in the sheet', () => {
    const description = PenalCode.find('1.2')?.description ?? '';

    expect(description).toMatch(/^Será sancionado todo aquel que estacione un vehículo/);
    expect(description).toContain('incluyendo:\n• Cualquier lugar no designado para estacionar');
    expect(description).not.toContain('\\n');
  });

  it.each([
    [Severity.Minor, 30],
    [Severity.Moderate, 56],
    [Severity.Serious, 22],
    [Severity.Federal, 45],
  ])('keeps the severity of the table (%s: %i)', (severity, count) => {
    expect(PenalCode.articles.filter((article) => article.severity === severity)).toHaveLength(count);
  });

  it('finds an article by its number', () => {
    const article = PenalCode.find(' 8.7 ');

    expect(article).not.toBeNull();
    expect([article?.name, article?.fine, article?.jail, article?.severityName, article?.citation]).toEqual([
      'Tentativa de Asesinato a un funcionario público',
      '$12,000',
      '120',
      'Federal',
      'Código Penal, Art. 8.7',
    ]);
  });

  it('an article without sanction in the table keeps the dash', () => {
    const article = PenalCode.find('4.14');

    expect(article).not.toBeNull();
    expect([article?.fine, article?.jail]).toEqual(['—', '—']);
  });

  it.each(['5.4', '7.12', '10.1', ''])('does not make up articles that are not in the table (%j)', (number) => {
    expect(PenalCode.find(number)).toBeNull();
  });

  it.each([
    ['8.7', '8.7'],
    ['8,7', '8.7'],
    ['Art. 8.7', '8.7'],
    ['artículo 9.2', '9.2'],
    ['art 2.16', '2.16'],
  ])('searching %j puts article %s first', (text, expected) => {
    expect(numbers(text, 5)[0]).toBe(expected);
  });

  it('searching a section lists it in order', () => {
    const found = numbers('9', 50);

    expect(found).toHaveLength(11);
    expect(found[0]).toBe('9.1');
    for (const number of found) {
      expect(number).toMatch(/^9\./);
    }
  });

  it('a number with one decimal also offers the ones that follow', () => {
    const found = numbers('8.1', 20);

    expect(found[0]).toBe('8.1');
    expect(found).toContain('8.10');
    expect(found).toContain('8.19');
    expect(found).not.toContain('8.2');
  });

  it.each([
    ['evasion de pago', '2.16'],
    ['EVASIÓN DE PAGO', '2.16'],
    ['tentativa asesinato funcionario', '8.7'],
    ['violac', '4.13'],
  ])('searching a name ignores accents, case and missing words (%j)', (text, expected) => {
    expect(numbers(text, 8)).toContain(expected);
  });

  it('the name that starts with the text comes first', () => {
    const found = PenalCode.search('secuestro', 10);

    expect(found[0].name).toMatch(/^Secuestro/);
    expect(found.map((article) => article.number)).toContain('8.22');
  });

  it('a slip of the keyboard still finds the article', () => {
    const names = PenalCode.search('sequestro', 10).map((article) => article.name);

    expect(names).toContainEqual(expect.stringMatching(/^Secuestro/));
  });

  it.each(['', '   ', 'zzzzzz', '99'])('finds nothing when nothing matches (%j)', (text) => {
    expect(PenalCode.search(text, 10)).toEqual([]);
  });

  it('never returns more than asked', () => {
    expect(PenalCode.search('de', 3)).toHaveLength(3);
    expect(PenalCode.search('robo', 0)).toEqual([]);
  });

  it.each([
    ['8.7, 8.21', ['8.7', '8.21']],
    ['8.7 8.21 8.14', ['8.7', '8.21', '8.14']],
    ['art. 8,7 y 8,14', ['8.7', '8.14']],
    ['Art 8.6; Artículo 8.21', ['8.6', '8.21']],
    ['8.7, 8.7, 99.1', ['8.7', '99.1']],
  ])('reads several article numbers written at once (%j)', (text, expected) => {
    expect(PenalCode.listIn(text)).toEqual(expected);
  });

  it.each(['8.7', 'art. 8,7', '8', '8, 7', 'robo, 8.7', 'tentativa de asesinato', ''])('one article or a name is not a list (%j)', (text) => {
    expect(PenalCode.listIn(text)).toBeNull();
  });

  it('carries when to use the articles that are easy to mix up', () => {
    expect(PenalCode.find('8.21')?.note).toBe('El funcionario está en el suelo y lo rematan.');
    expect(PenalCode.find('8.24')?.note).toContain('TEC-9');
    expect(PenalCode.find('1.1')?.note).toBe('');
  });
});
