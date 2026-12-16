import { describe, expect, it } from 'vitest';
import { Ficha, FichaField, FichaFields, Sex } from './ficha';

describe('Ficha', () => {
  it('has reports only filled fields', () => {
    const ficha = new Ficha({ name: 'Dario Fuentes', sex: Sex.Male, arrests: 0 });
    expect(FichaFields.all.filter((f) => ficha.has(f))).toEqual([FichaField.Name, FichaField.Sex, FichaField.Arrests]);
  });

  it('withNumber rejects text fields', () => {
    expect(() => new Ficha().withNumber(FichaField.Name, 1)).toThrow(RangeError);
  });

  it('withFieldFrom copies one field only', () => {
    const copy = new Ficha({ name: 'A' }).withFieldFrom(new Ficha({ name: 'B', age: 30 }), FichaField.Age);
    expect([copy.name, copy.age]).toEqual(['A', 30]);
  });
});
