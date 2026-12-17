// Comprobación con capturas reales, que no se suben al repositorio porque llevan datos de jugadores:
//   TAI_CAPTURAS=<carpeta> npx vitest run bench/realCaptures.test.ts
// Lee cada PNG o JPG de la carpeta por el mismo camino que la página. Junto a cada una puede haber un
// JSON con los campos esperados, el mismo que usan los tests de escritorio (name, code, sex, age,
// ethnicity, residence, byc, bolos, arrests); sin él solo se cuenta cuántos de los nueve salen. Un
// campo mal leído o sin leer pero marcado para revisar se apunta y no hace fallar la prueba: la
// página lo resalta y el usuario lo corrige antes de copiar. Uno mal y sin marcar, sí.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CaptureReader } from '../src/core/fichas/captureReader';
import { Ficha, FichaFields, type FichaField } from '../src/core/fichas/ficha';
import { readFicha } from '../src/ocr/readFicha';
import { createNodeRecognizer, loadRgba } from './nodeOcr';

const folder = process.env['TAI_CAPTURAS'];

describe.runIf(folder !== undefined && existsSync(folder))('real captures', () => {
  it('reads them with no wrong field left unflagged', { timeout: 900_000 }, async () => {
    const reader = new CaptureReader(await createNodeRecognizer());
    const rows: string[] = [];
    const failures: string[] = [];

    for (const file of readdirSync(folder!).filter((f) => /\.(png|jpe?g)$/i.test(f)).sort()) {
      const started = performance.now();
      const { reading } = await readFicha(await loadRgba(join(folder!, file)), reader);
      const elapsed = performance.now() - started;

      const expected = expectedFor(join(folder!, file));
      const wrong = FichaFields.all.filter((field) =>
        expected === null ? !reading.ficha.has(field) : reading.ficha[field] !== expected[field],
      );
      const flagged = wrong.filter((field) => reading.fieldsToReview.includes(field));
      const silent = wrong.filter((field) => !flagged.includes(field));
      rows.push(
        [file, `${elapsed.toFixed(0)} ms`, `${FichaFields.all.length - wrong.length}/9`, list(flagged), list(silent)].join(' | '),
      );
      failures.push(...silent.map((field) => `${file} ${field}`));
    }

    console.log(['captura | tiempo | bien | para revisar | mal sin aviso', ...rows].join('\n'));
    expect(failures).toEqual([]);
  });
});

/** Los campos del JSON de al lado, con los nombres de escritorio; null si no hay JSON. */
function expectedFor(image: string): Ficha | null {
  const json = image.replace(/\.[^.]+$/, '.json');
  if (!existsSync(json)) {
    return null;
  }

  // Escritorio no distingue mayúsculas en los nombres de los campos.
  const read = JSON.parse(readFileSync(json, 'utf8')) as Record<string, unknown>;
  const value = Object.fromEntries(Object.entries(read).map(([key, v]) => [key.toLowerCase(), v]));
  return new Ficha({
    name: value['name'] as string,
    code: value['code'] as string,
    sex: String(value['sex']).toLowerCase() as Ficha['sex'],
    age: value['age'] as number,
    ethnicity: value['ethnicity'] as string,
    residence: value['residence'] as string,
    activeByC: (value['byc'] ?? value['activebyc']) as number,
    bolos: value['bolos'] as number,
    arrests: value['arrests'] as number,
  });
}

function list(fields: readonly FichaField[]): string {
  return fields.length === 0 ? '-' : fields.join(', ');
}
