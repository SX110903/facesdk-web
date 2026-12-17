import { describe, expect, it } from 'vitest';
import { ChatText } from './chatText';

describe('ChatText', () => {
  it.each([
    ['Torre  Davis', 'Torre Davis'],
    ['Dario\nFuentes', 'Dario Fuentes'],
    ['//do algo', 'do algo'],
    [' / /me salta', 'me salta'],
    ['a\u200Bb', 'ab'],
    [null, ''],
  ])('clean(%j) is %j', (text, expected) => {
    expect(ChatText.clean(text)).toBe(expected);
  });

  it('cuts overlong values', () => {
    expect(ChatText.clean('x'.repeat(500))).toHaveLength(60);
  });

  it('does not split a character in two', () => {
    expect(ChatText.clean('x'.repeat(59) + '\u{1F600}')).toBe('x'.repeat(59));
  });
});
