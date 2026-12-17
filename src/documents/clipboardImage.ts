/**
 * Copia la imagen de un documento para pegarla con Ctrl+V. Si el navegador no sabe copiar
 * imágenes o no le deja (permiso denegado, página sin foco), la descarga para que no se pierda.
 * La imagen puede llegar aún por dibujar: Safari solo copia si el ClipboardItem se crea en el
 * mismo clic, antes de tenerla.
 */
export async function copyImage(
  png: Blob | Promise<Blob>,
  fileName = 'documento.png',
): Promise<'copied' | 'downloaded'> {
  try {
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
    return 'copied';
  } catch {
    downloadBlob(await png, fileName);
    return 'downloaded';
  }
}

/** Descarga un archivo hecho en la página, como el «Guardar» de escritorio sin diálogo. */
export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();

  // La descarga empieza después del clic: la dirección se suelta cuando ya ha tenido tiempo de leerse.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
