import { inflateSync } from 'node:zlib';
import { createCanvas } from '@napi-rs/canvas';
import { describe, expect, it } from 'vitest';
import { pngToPdf } from './exportPdf';

// Una hoja en blanco de 794 px de ancho, dibujada al doble como las de verdad.
function sheetPng(width = 1588, height = 400): Blob {
  const canvas = createCanvas(width, height);
  const context = canvas.getContext('2d');
  context.fillStyle = '#FFFFFF';
  context.fillRect(0, 0, width, height);
  return new Blob([new Uint8Array(canvas.toBuffer('image/png'))], { type: 'image/png' });
}

describe('pngToPdf', () => {
  it('produces a one-page PDF the size of the sheet', async () => {
    const pdf = await pngToPdf(sheetPng(), 'Informe Técnico TI');

    const text = Buffer.from(await pdf.arrayBuffer()).toString('latin1');
    expect(pdf.type).toBe('application/pdf');
    expect(text.startsWith('%PDF-1.')).toBe(true);
    expect(text).toContain('%%EOF');
    expect(text.match(/\/Type \/Page\b/g)).toHaveLength(1);
    expect(text).toContain('/Count 1');
    // 794 px a 96 ppp son 595,5 puntos, el ancho de un A4; los 400 px de alto, 150.
    const [, width, height] = /\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/.exec(text)!;
    expect([Number(width), Number(height)]).toEqual([595.5, 150]);
  });

  // Con el rojo y el azul cambiados de sitio, o con la imagen guardada como JPEG, el PDF seguiría
  // siendo válido: hay que mirar los colores.
  it('keeps the colours of the image', async () => {
    const colours = [[255, 0, 0], [0, 255, 0], [0, 0, 255], [255, 255, 255]];
    const canvas = createCanvas(colours.length, 1);
    const context = canvas.getContext('2d');
    colours.forEach(([red, green, blue], x) => {
      context.fillStyle = `rgb(${red}, ${green}, ${blue})`;
      context.fillRect(x, 0, 1, 1);
    });

    const pdf = await pngToPdf(new Blob([new Uint8Array(canvas.toBuffer('image/png'))], { type: 'image/png' }));

    expect(embeddedRgb(Buffer.from(await pdf.arrayBuffer()))).toEqual(colours.flat());
  });
});

// jsPDF mete la imagen como RGB comprimido con zlib. Cada fila lleva delante su filtro de PNG, que con
// la compresión rápida es Sub: cada byte va como diferencia con el mismo del píxel anterior.
function embeddedRgb(pdf: Buffer): number[] {
  const header = /\/ColorSpace \/DeviceRGB\b[\s\S]*?\/Length (\d+)[\s\S]*?stream\r?\n/.exec(pdf.toString('latin1'));
  expect(header, 'El PDF no lleva la imagen en color.').not.toBeNull();
  const start = header!.index + header![0].length;
  const [filter, ...row] = inflateSync(pdf.subarray(start, start + Number(header![1])));
  expect(filter).toBe(1);

  const rgb: number[] = [];
  row.forEach((delta, i) => rgb.push((delta + (rgb[i - 3] ?? 0)) & 0xff));
  return rgb;
}
