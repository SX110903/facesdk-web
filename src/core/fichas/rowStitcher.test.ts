import { describe, expect, it } from 'vitest';
import { FichaReader } from './fichaReader';
import { MdcCapture } from './mdcCapture';
import { RowStitcher } from './rowStitcher';

describe('RowStitcher', () => {
  it('puts each number right after its label', () => {
    const reading = FichaReader.read(new MdcCapture({ activeByC: null, arrests: null }).toPage());

    const composite = RowStitcher.compose(reading.rowsToRetry);

    expect(composite.pieces.map((p) => p.fitToInk)).toEqual([false, true, false, true]);
    const gap = composite.pieces[1]!.target.x - composite.pieces[0]!.target.right;
    expect(gap).toBeGreaterThanOrEqual(1);
    expect(gap).toBeLessThanOrEqual(13);
  });
});
