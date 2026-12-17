import { jsPDF } from 'jspdf';
import { scale } from './exportImage';

// La hoja se diseñó a 96 píxeles por pulgada; el PDF se mide en puntos, 72 por pulgada.
const pointsPerPixel = 72 / 96;

/**
 * Un documento como PDF de una sola página, con la misma imagen que se copia o se guarda como
 * PNG, para que lo que se entrega sea idéntico sea cual sea el formato. La página mide lo que
 * mide la hoja: la imagen viene al doble y la hoja de 794 px da un A4 de ancho.
 */
export async function pngToPdf(png: Blob, title?: string): Promise<Blob> {
  const bytes = new Uint8Array(await png.arrayBuffer());

  // El ancho y el alto van en la cabecera IHDR del PNG, sin necesidad de decodificarlo.
  const header = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const width = (header.getUint32(16) / scale) * pointsPerPixel;
  const height = (header.getUint32(20) / scale) * pointsPerPixel;

  const pdf = new jsPDF({
    orientation: width > height ? 'landscape' : 'portrait',
    unit: 'pt',
    format: [width, height],
    compress: true,
  });
  pdf.setProperties({ title: title ?? '', creator: 'Tai' });

  // Sin pérdida y con la compresión rápida: la imagen es casi todo papel blanco y apenas gana con más.
  pdf.addImage(bytes, 'PNG', 0, 0, width, height, undefined, 'FAST');
  return pdf.output('blob');
}
