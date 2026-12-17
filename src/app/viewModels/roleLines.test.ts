import { describe, expect, it } from 'vitest';
import { FichaReader } from '../../core/fichas/fichaReader';
import { MdcCapture } from '../../core/fichas/mdcCapture';
import { RoleGenerator } from '../../core/roles/roleGenerator';
import { Workbench } from '../testing/workbench';

const sampleLines = (capture = new MdcCapture()) => new RoleGenerator().generate(FichaReader.read(capture.toPage()).ficha);

describe('Copy next', () => {
  it('copyNext copies 1 to 4 in order and then nothing', async () => {
    const bench = Workbench.withCapture();
    await bench.readSampleAsync();
    const expected = sampleLines().map((line) => line.chatMessage);

    for (let i = 0; i < 4; i++) {
      await bench.main.copyNext();
      expect(bench.clipboard.text).toBe(expected[i]);
      expect(bench.main.copiedLines.has(i + 1)).toBe(true);
    }

    bench.clipboard.text = null;
    await bench.main.copyNext();

    expect(bench.clipboard.text).toBeNull();
    expect(bench.main.lines.some((line) => line.isNext)).toBe(false);
  });

  it('copyNext skips the lines that are not ready and comes back to them once they are', async () => {
    const capture = new MdcCapture({ gender: '' });
    const bench = Workbench.withCapture(capture);
    await bench.readSampleAsync();
    // Sin género no se puede escribir ni el primer mensaje ni el último.
    expect(bench.main.lines.map((line) => line.isReady)).toEqual([false, true, true, false]);

    await bench.main.copyNext();
    expect(bench.clipboard.text).toBe(sampleLines(capture)[1].chatMessage);
    await bench.main.copyNext();
    expect(bench.clipboard.text).toBe(sampleLines(capture)[2].chatMessage);
    expect([...bench.main.copiedLines]).toEqual([2, 3]);

    bench.clipboard.text = null;
    await bench.main.copyNext();
    expect(bench.clipboard.text).toBeNull();

    bench.main.isFemale = true;
    await bench.main.copyNext();
    expect(bench.clipboard.text).toMatch(/^\/me /);
    await bench.main.copyNext();
    expect(bench.clipboard.text).toMatch(/^\/do La Ficha Gubernamental mostraría/);
    expect([...bench.main.copiedLines]).toEqual([2, 3, 1, 4]);
  });

  it('another capture starts the copies again', async () => {
    const bench = Workbench.withCapture();
    await bench.readSampleAsync();
    await bench.main.copyNext();

    await bench.readSampleAsync();

    expect(bench.main.copiedLines.size).toBe(0);
    expect(bench.main.lines[0].isNext).toBe(true);
  });
});
