/** El doble de resolución, como el «Guardar PNG» de la web: se lee bien al ampliarlo. */
export const scale = 2;

/**
 * Dibuja una hoja en una imagen PNG, como DocumentImage.cs. La hoja tiene que ser la de la
 * imagen (sin editable), estar en el documento aunque sea fuera de la vista (con display:none
 * no hay nada que dibujar) y sin escalar: sale a 1588 px de ancho.
 */
export async function renderSheetToPng(node: HTMLElement): Promise<Blob> {
  // La firma va en Caveat: si no está cargada cuando se dibuja, sale con otra letra. Si no llega a
  // cargar, la firma sale con otra antes que quedarse sin documento.
  await document.fonts.load('40px Caveat').catch(() => undefined);
  await document.fonts.ready;
  await Promise.all(Array.from(node.querySelectorAll('img'), loaded));

  // La foto se ajusta a su marco en su evento load, y una data URL consta como cargada antes de que
  // ese evento salga: se le deja pasar delante.
  await new Promise((resolve) => setTimeout(resolve));

  // Va en un archivo aparte, como cuenta loadExportLibraries en exportPdf.
  const { default: html2canvas } = await import('html2canvas-pro');
  const canvas = await html2canvas(node, { scale, backgroundColor: '#FFFFFF', logging: false });
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (png) => (png ? resolve(png) : reject(new Error('No se ha podido preparar la imagen del documento.'))),
      'image/png',
    ),
  );
}

// Una imagen rota se dibuja igual: no hay por qué quedarse sin documento.
function loaded(image: HTMLImageElement): Promise<unknown> | undefined {
  if (image.complete) {
    return undefined;
  }

  return new Promise((done) => {
    image.addEventListener('load', done, { once: true });
    image.addEventListener('error', done, { once: true });
  });
}
