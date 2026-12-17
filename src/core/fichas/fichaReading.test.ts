import { describe, expect, it } from 'vitest';
import { Box } from '../ocr/ocrPage';
import { Ficha, FichaField } from './ficha';
import { FichaReading, ReadingNote, unsureReading } from './fichaReading';

describe('FichaReading', () => {
  it('completing keeps what was already read', () => {
    const first = new FichaReading(new Ficha({ name: 'Iker Soto', code: '#KQRT' }), [new ReadingNote(FichaField.Code, 'dudoso')]);
    const second = new FichaReading(new Ficha({ name: 'Otro', code: '#XXXX', age: 23, photoLoaded: false }), [
      new ReadingNote(FichaField.Age, 'revisar'),
    ]);

    const merged = first.completeWith(second);

    expect(merged.ficha.name).toBe('Iker Soto');
    expect(merged.ficha.code).toBe('#KQRT');
    expect(merged.ficha.age).toBe(23);
    expect(merged.ficha.photoLoaded).toBe(false);
    expect(merged.notes.map((n) => n.message)).toContain('dudoso');
    expect(merged.notes.map((n) => n.message)).toContain('revisar');
  });

  it('what it borrows keeps the notes of the other reading', () => {
    const first = new FichaReading(new Ficha({ name: 'Iker Soto' }), []);
    const second = new FichaReading(new Ficha({ bolos: 20, arrests: 3 }), [new ReadingNote(FichaField.Arrests, 'revisar')]);

    const merged = first.completeWith(second);

    expect(merged.ficha.bolos).toBe(20);
    expect(merged.ficha.arrests).toBe(3);
    expect(merged.notes.filter((n) => n.field === FichaField.Bolos || n.field === FichaField.Arrests)).toEqual([
      new ReadingNote(FichaField.Arrests, 'revisar'),
    ]);
  });

  it('a number read again the same and with confidence loses the second-pass and unsure notes', () => {
    const otherPass = 'Leído en otra pasada; compruébalo.';
    const reading = new FichaReading(new Ficha({ bolos: 4 }), [
      new ReadingNote(FichaField.Bolos, otherPass),
      new ReadingNote(FichaField.Bolos, unsureReading),
      new ReadingNote(FichaField.Bolos, 'revisar'),
    ]);

    const bolos = (r: FichaReading) => r.notes.filter((n) => n.field === FichaField.Bolos).map((n) => n.message);

    expect(bolos(reading.withRereadNumber(FichaField.Bolos, { text: '4', confidence: 85 }))).toEqual(['revisar']);
    const all = [otherPass, unsureReading, 'revisar'];
    expect(bolos(reading.withRereadNumber(FichaField.Bolos, { text: '4', confidence: 84 }))).toEqual(all);
    expect(bolos(reading.withRereadNumber(FichaField.Bolos, { text: '14', confidence: 99 }))).toEqual(all);
    expect(bolos(reading.withRereadNumber(FichaField.Bolos, { text: '', confidence: 99 }))).toEqual(all);
  });

  it('completing takes the source of what it borrows', () => {
    const here = new Box(1, 1, 1, 1);
    const there = new Box(2, 2, 2, 2);
    const first = new FichaReading(new Ficha({ name: 'Iker Soto' }), [], [], null, new Map([[FichaField.Name, here]]));
    const second = new FichaReading(new Ficha({ name: 'Otro', bolos: 20 }), [], [], null, new Map([
      [FichaField.Name, there],
      [FichaField.Bolos, there],
    ]));

    const merged = first.completeWith(second);

    expect(merged.sources.get(FichaField.Name)).toBe(here);
    expect(merged.sources.get(FichaField.Bolos)).toBe(there);
  });
});
