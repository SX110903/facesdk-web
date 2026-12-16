import { describe, expect, it } from 'vitest';
import { Box, OcrPage, OcrWord } from './ocrPage';

describe('Box', () => {
  it('union covers both boxes', () => {
    const union = new Box(10, 20, 5, 5).union(new Box(0, 30, 4, 10));
    expect([union.x, union.y, union.right, union.bottom]).toEqual([0, 20, 15, 40]);
  });
});

describe('OcrPage', () => {
  it('drops blank words', () => {
    const page = new OcrPage([new OcrWord(' ', new Box(0, 0, 1, 1)), new OcrWord('Edad', new Box(0, 0, 1, 1))], 10, 10);
    expect(page.words.map((w) => w.text)).toEqual(['Edad']);
  });
});
