import { scale } from './exportImage';

// La hoja se diseñó a 96 píxeles por pulgada; el PDF se mide en puntos, 72 por pulgada.
const pointsPerPixel = 72 / 96;

/**
 * Carga con qué se dibujan los documentos y se hacen sus PDF, que va en archivos aparte para que
 * la página abra antes. Falla si no se ha podido cargar.
 */
export async function loadExportLibraries(): Promise<void> {
  await Promise.all([import('html2canvas-pro'), import('jspdf')]);
}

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

  // Va en un archivo aparte, como cuenta loadExportLibraries.
  const { jsPDF } = await import('jspdf');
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
