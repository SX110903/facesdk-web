import { describe, expect, it } from 'vitest';
import { TextKey } from './textKey';

describe('TextKey', () => {
  it.each([
    ['Nº de arrestos', 'no de arrestos'],
    ['Identificación', 'identificacion'],
    ['  BOLO   Relacionados ', 'bolo relacionados'],
  ])('from(%j) is %j', (text, expected) => {
    expect(TextKey.from(text)).toBe(expected);
  });

  it('a heading is not taken for the identification label', () => {
    expect(TextKey.resembles('informacion', 'identificacion')).toBe(false);
  });

  it('tolerates one OCR slip in a short word', () => {
    expect(TextKey.resembles('genaro', 'genero')).toBe(true);
  });
});
