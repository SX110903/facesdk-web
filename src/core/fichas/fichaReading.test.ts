import { describe, expect, it } from 'vitest';
import { Box } from '../ocr/ocrPage';
import { Ficha, FichaField, FichaFields } from './ficha';
import { codesDiffer, FichaReading, ReadingNote, unsureReading } from './fichaReading';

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

  it('scaled multiplies every box and keeps the ficha and its notes', () => {
    const note = new ReadingNote(FichaField.Bolos, unsureReading);
    const reading = new FichaReading(new Ficha({ name: 'Dario Fuentes', bolos: 4 }), [note], [], new Box(10, 20, 30, 30), new Map([
      [FichaField.Bolos, new Box(100, 50, 8, 10)],
    ]), new Box(5, 6, 7, 8));

    const scaled = reading.scaled(2);

    expect(scaled.ficha).toBe(reading.ficha);
    expect(scaled.notes).toEqual(reading.notes);
    expect(scaled.photo).toEqual(new Box(20, 40, 60, 60));
    expect(scaled.sources.get(FichaField.Bolos)).toEqual(new Box(200, 100, 16, 20));
    expect(scaled.captionCode).toEqual(new Box(10, 12, 14, 16));
  });

  it('a note on every field goes behind the notes each field already had', () => {
    const differ = new ReadingNote(FichaField.Code, codesDiffer('#QGSH', '#OOSH'));
    const reading = new FichaReading(new Ficha({ name: 'Ana Ruiz', code: '#QGSH', age: 31 }), [differ]);

    const marked = reading.withNoteOnEveryField('pequeña');

    // Cada campo enseña su primera nota: el código, las dos lecturas; el nombre, la nueva; lo que
    // falta, que no se ha podido leer.
    const shown = (field: FichaField) => marked.notes.find((n) => n.field === field)?.message;
    expect(marked.fieldsToReview).toEqual(expect.arrayContaining([...FichaFields.all]));
    expect(shown(FichaField.Code)).toBe(differ.message);
    expect(shown(FichaField.Name)).toBe('pequeña');
    expect(shown(FichaField.Age)).toBe('pequeña');
    expect(shown(FichaField.Bolos)).toBe('No he podido leer los BOLO.');
  });
});
