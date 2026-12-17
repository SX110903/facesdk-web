/**
 * La imagen del portapapeles para el botón «Pegar del portapapeles». Null si no hay ninguna. Falla
 * si el navegador no deja leerlo desde un botón; con Ctrl+V llega en el propio evento y no hace falta.
 */
export async function readClipboardImage(): Promise<Blob | null> {
  for (const item of await navigator.clipboard.read()) {
    const type = item.types.find((kind) => kind.startsWith('image/'));
    if (type !== undefined) {
      return item.getType(type);
    }
  }

  return null;
}
