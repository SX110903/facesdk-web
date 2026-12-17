import { describe, expect, it, vi } from 'vitest';
import { FichaReader } from '../../core/fichas/fichaReader';
import { MdcCapture } from '../../core/fichas/mdcCapture';
import { RoleGenerator } from '../../core/roles/roleGenerator';
import { Workbench } from '../testing/workbench';
import { StatusKind } from './statusKind';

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

  it('copyNext does not skip a line that is not ready: it says what it lacks and copies nothing', async () => {
    const bench = Workbench.withCapture(new MdcCapture({ gender: '' }));
    await bench.readSampleAsync();
    // Sin género no se puede escribir ni el primer mensaje ni el último.
    expect(bench.main.lines.map((line) => line.isReady)).toEqual([false, true, true, false]);
    expect(bench.main.lines[0].isNext).toBe(true);

    await bench.main.copyNext();

    expect(bench.clipboard.text).toBeNull();
    expect(bench.main.copiedLines.size).toBe(0);
    expect(bench.main.statusKind).toBe(StatusKind.Warning);
    expect(bench.main.status).toBe('Falta el género.');

    bench.main.isFemale = true;
    for (const line of bench.main.lines) {
      await bench.main.copyNext();
      expect(bench.clipboard.text).toBe(`${line.command} ${line.text}`);
    }

    expect([...bench.main.copiedLines]).toEqual([1, 2, 3, 4]);
  });

  it('without a ficha no line is next, until one is typed by hand', async () => {
    const bench = Workbench.withCapture();
    expect(bench.main.lines.some((line) => line.isNext)).toBe(false);

    await bench.main.copyNext();
    expect(bench.clipboard.text).toBeNull();

    const { main } = bench;
    main.name.value = 'Dario Fuentes';
    main.code.value = '#PLMX';
    main.isMale = true;

    expect(main.lines[0].isNext).toBe(true);
    await main.copyNext();
    expect(bench.clipboard.text).toMatch(/^\/me abre el clip en la laptop, lo pausa en el rostro del sujeto/);
  });

  it('the hint says what is missing in plain Spanish', () => {
    const { main } = Workbench.withCapture();
    main.name.value = 'Dario Fuentes';
    expect(main.lines[0].missingHint).toBe('Faltan el género y el código.');

    main.code.value = '#PLMX';
    expect(main.lines[0].missingHint).toBe('Falta el género.');
  });

  it('nothing is copied while another capture is being read: the lines are still of the previous one', async () => {
    const bench = Workbench.withCapture();
    await bench.readSampleAsync();
    let open = () => {};
    bench.engine.gate = new Promise((resolve) => (open = resolve));
    const reading = bench.readSampleAsync(300);
    await vi.waitFor(() => expect(bench.main.isReading).toBe(true));

    await bench.main.copyNext();
    await bench.main.copyLineCommand.execute('1');
    await bench.main.lines[3].copyCommand.execute();

    expect(bench.clipboard.text).toBeNull();
    expect(bench.main.lines.map((line) => line.copyCommand.canExecute())).toEqual([false, false, false, false]);

    open();
    await reading;
    expect(bench.main.lines.map((line) => line.copyCommand.canExecute())).toEqual([true, true, true, true]);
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
