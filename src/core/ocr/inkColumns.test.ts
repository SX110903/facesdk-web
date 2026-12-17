import { describe, expect, it } from 'vitest';
import { InkColumns } from './inkColumns';

const ink = (pattern: string): boolean[] => [...pattern].map((c) => c === '#');

describe('InkColumns', () => {
  it.each([
    ['..##.#..', 1, 2, 5],
    ['##....##.#', 1, 6, 9],
    ['##....##.#', 4, 0, 9],
    ['#.......', 1, 0, 0],
  ])('finds the last group of %j with gaps up to %i', (columns, maxGap, start, end) => {
    expect(InkColumns.lastGroup(ink(columns), maxGap)).toEqual({ start, end });
  });

  it.each([
    ['##....######.#..', 8, 1, 6, 13],
    ['##.##', 3, 1, 0, 4],
  ])('grows %j around %i', (rows, center, maxGap, start, end) => {
    expect(InkColumns.groupAround(ink(rows), center, maxGap)).toEqual({ start, end });
  });

  it('nothing grows from an empty centre', () => {
    expect(InkColumns.groupAround([true, false, true], 1, 3)).toBeNull();
  });

  it('an empty crop has no group', () => {
    expect(InkColumns.lastGroup([false, false, false], 1)).toBeNull();
  });
});
