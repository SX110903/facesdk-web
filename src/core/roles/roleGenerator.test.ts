import { describe, expect, it } from 'vitest';
import { Ficha, FichaField, Sex } from '../fichas/ficha';
import { RoleGenerator } from './roleGenerator';
import { RoleTemplate } from './roleTemplate';

const dario = new Ficha({
  name: 'Dario Fuentes',
  code: '#PLMX',
  sex: Sex.Male,
  age: 21,
  ethnicity: 'Caucásica',
  residence: 'Adams',
  activeByC: 0,
  bolos: 0,
  arrests: 6,
});

// El bloque de ejemplo del README de la app de escritorio, copiado tal cual.
const readmeExample = `/me abre el clip en la laptop, lo pausa en el rostro del sujeto y extrae el fotograma como imagen. Inicia el programa FaceSDK y sube la imagen de #PLMX en un archivo codificado en TIFF al programa.
/do FaceSDK comenzaría a comparar todos los rostros con la base de datos a nivel estatal. La pantalla iría indicando 30%... 60%... 80%... 100%. ROSTRO ENCONTRADO. Se ha encontrado una similitud con un rostro en la base de datos.
/me abre la ficha que devuelve el programa, compara su foto con el fotograma, guarda ambos en la carpeta de la causa y cierra FaceSDK.
/do La Ficha Gubernamental mostraría: Dario Fuentes, #PLMX, masculino, 21 años, caucásica, residencia Adams. Constaría 0 ByC activos, 0 BOLO y 6 arrestos. Archivos guardados en la carpeta de la causa.`;

describe('RoleGenerator', () => {
  it('writes the four messages used in game', () => {
    const lines = new RoleGenerator().generate(dario).map((l) => l.chatMessage);

    expect(lines).toEqual([
      '/me abre el clip en la laptop, lo pausa en el rostro del sujeto y extrae el fotograma como imagen. Inicia el programa FaceSDK y sube la imagen de #PLMX en un archivo codificado en TIFF al programa.',
      '/do FaceSDK comenzaría a comparar todos los rostros con la base de datos a nivel estatal. La pantalla iría indicando 30%... 60%... 80%... 100%. ROSTRO ENCONTRADO. Se ha encontrado una similitud con un rostro en la base de datos.',
      '/me abre la ficha que devuelve el programa, compara su foto con el fotograma, guarda ambos en la carpeta de la causa y cierra FaceSDK.',
      '/do La Ficha Gubernamental mostraría: Dario Fuentes, #PLMX, masculino, 21 años, caucásica, residencia Adams. Constaría 0 ByC activos, 0 BOLO y 6 arrestos. Archivos guardados en la carpeta de la causa.',
    ]);
  });

  it('produces the README example byte for byte', () => {
    const text = new RoleGenerator()
      .generate(dario)
      .map((l) => l.chatMessage)
      .join('\n');

    expect(text).toBe(readmeExample);
  });

  it('adapts to a woman whose photo does not load', () => {
    const marta = dario.with({
      name: 'Marta Vidal',
      code: '#ZBNA',
      sex: Sex.Female,
      age: 28,
      arrests: 1,
      photoLoaded: false,
    });

    const lines = new RoleGenerator().generate(marta);

    expect(lines[0].text).toContain('en el rostro de la sujeta');
    expect(lines[2].chatMessage).toBe(
      '/me abre la ficha que devuelve el programa, la guarda junto al fotograma en la carpeta de la causa y cierra FaceSDK.',
    );
    expect(lines[3].text).toMatch(
      /Constaría 0 ByC activos, 0 BOLO y 1 arresto\. Archivos guardados en la carpeta de la causa\.$/,
    );
  });

  it('uses singular when there is only one', () => {
    const text = new RoleGenerator().generate(dario.with({ age: 1, activeByC: 1, bolos: 1, arrests: 1 }))[3].text;

    expect(text).toContain(', 1 año,');
    expect(text).toContain('Constaría 1 ByC activo, 1 BOLO y 1 arresto.');
  });

  it('leaves a visible gap for each missing field', () => {
    const lines = new RoleGenerator().generate(dario.with({ code: '', age: null, sex: Sex.Unknown }));

    expect(lines[0].isReady).toBe(false);
    expect(lines[0].missing).toEqual([FichaField.Sex, FichaField.Code]);
    expect(lines[0].text).toContain('[código]');
    expect(lines[1].isReady).toBe(true);
    expect(lines[2].isReady).toBe(true);
    expect(lines[3].missing).toEqual([FichaField.Sex, FichaField.Age, FichaField.Code]);
    expect(lines[3].text).toContain('[género], [?] años');
  });

  it('never splits a message even if a field tries to', () => {
    const sneaky = dario.with({ name: 'Dario\r\n/ooc hola', residence: 'Adams\u2028/me baila' });

    for (const line of new RoleGenerator().generate(sneaky)) {
      expect(line.chatMessage).not.toMatch(/[\n\r\u2028]/);
    }
  });

  it('uses the program and scope of the template', () => {
    const lines = new RoleGenerator(new RoleTemplate('ROC', 'nacional')).generate(dario);

    expect(lines[0].text).toContain('Inicia el programa ROC');
    expect(lines[1].text).toMatch(/^ROC comenzaría a comparar todos los rostros con la base de datos a nivel nacional\./);
    expect(lines[2].text).toMatch(/cierra ROC\.$/);
  });

  it('an empty template falls back to FaceSDK', () => {
    const template = new RoleTemplate(' ', '\n');

    expect(template).toEqual(RoleTemplate.default);
    expect(template.equals(RoleTemplate.default)).toBe(true);
  });
});
