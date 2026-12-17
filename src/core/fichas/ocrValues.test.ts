import { describe, expect, it } from 'vitest';
import { Sex } from './ficha';
import { OcrValues } from './ocrValues';

describe('OcrValues', () => {
  it.each<[string, number | null]>([
    ['6', 6],
    ['A 1', 1],
    ['A1', 1],
    ['O', 0],
    ['1O', 10],
    ['  23 ', 23],
    ['Adams', null],
    ['', null],
    ['12345', null],
    ['arrestos6', 6],
    ['(0)', 0],
    ['Activos', null],
    ['l2', 12],
    ['()', null],
  ])('number(%j) is %j', (text, expected) => {
    expect(OcrValues.number(text)).toBe(expected);
  });

  it.each<[string, string | null]>([
    ['#KQRT', '#KQRT'],
    ['# kqrt', '#KQRT'],
    ['HPLMX', '#PLMX'],
    ['FHWVRR', '#WVRR'],
    ['FWVRR', '#WVRR'],
    ['HAINZE', null],
    ['WRTE', '#WRTE'],
    ['#AB', null],
    ['Chamber', null],
  ])('code(%j) is %j', (text, expected) => {
    expect(OcrValues.code(text)).toBe(expected);
  });

  it.each(['#ßAB', 'Hﬁ12', '#KQRı'])('code(%j) is null, as with ToUpperInvariant', (text) => {
    expect(OcrValues.code(text)).toBeNull();
  });

  it.each<[string, Sex]>([
    ['Masculino', Sex.Male],
    ['Mascuiino', Sex.Male],
    ['FEMENINO', Sex.Female],
    ['Otro', Sex.Unknown],
  ])('sex(%j) is %j', (text, expected) => {
    expect(OcrValues.sex(text)).toBe(expected);
  });
});
