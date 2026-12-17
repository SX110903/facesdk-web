import type { SavedFile, SaveTarget } from '../../app/dialogs/dialogs';
import { downloadBlob } from '../../documents/clipboardImage';

// Los selectores de archivos y carpetas no están en los tipos del DOM: solo los tienen Chrome y Edge.
type Writable = { write(data: Blob): Promise<void>; close(): Promise<void> };
type FileHandle = { readonly name: string; createWritable(): Promise<Writable> };
type FolderHandle = { readonly name: string; getFileHandle(name: string, options: { create: true }): Promise<FileHandle> };
type Pickers = {
  showSaveFilePicker?: (options: {
    suggestedName: string;
    types: { description: string; accept: Record<string, string[]> }[];
  }) => Promise<FileHandle>;
  showDirectoryPicker?: (options: { id: string; mode: 'readwrite' }) => Promise<FolderHandle>;
};

const kinds: Record<string, { description: string; type: string }> = {
  pdf: { description: 'Documento PDF', type: 'application/pdf' },
  png: { description: 'Imagen PNG', type: 'image/png' },
};

/**
 * El «Guardar…» de escritorio: un archivo, donde elija el usuario; varios, en la carpeta que
 * elija. Solo elige el sitio: el selector se abre nada más hacer clic, antes de dibujar los
 * documentos, y cada archivo se escribe después. Donde el navegador no deja elegir, se
 * descargan. Null si se cierra el selector.
 */
export async function saveFiles(files: readonly SavedFile[]): Promise<SaveTarget | null> {
  const pickers = window as unknown as Pickers;
  try {
    if (files.length === 1 && pickers.showSaveFilePicker) {
      const [file] = files;
      const handle = await pickers.showSaveFilePicker({ suggestedName: file.name, types: typesOf(file.name) });
      return { folder: null, files: [{ name: handle.name, emptied: true, write: (blob) => write(handle, blob) }] };
    }

    if (files.length > 1 && pickers.showDirectoryPicker) {
      const folder = await pickers.showDirectoryPicker({ id: 'documentos', mode: 'readwrite' });
      return {
        folder: folder.name,
        files: files.map(({ name }) => ({
          name,
          write: async (blob) => write(await folder.getFileHandle(name, { create: true }), blob),
        })),
      };
    }
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      return null;
    }

    // El selector solo se abre mientras dura el clic: pasado ese momento lo rechaza con
    // SecurityError y se descargan, como en los navegadores que no lo tienen. Cualquier otra
    // negativa, como la de un selector que ya está abierto, no ha guardado nada y se cuenta.
    if (!(error instanceof DOMException && error.name === 'SecurityError')) {
      throw error;
    }
  }

  return { folder: null, files: files.map(({ name }) => ({ name, write: async (blob) => downloadBlob(blob, name) })) };
}

async function write(handle: FileHandle, blob: Blob): Promise<void> {
  const writable = await handle.createWritable();
  await writable.write(blob);
  await writable.close();
}

function typesOf(name: string) {
  const extension = name.slice(name.lastIndexOf('.') + 1).toLowerCase();
  const kind = kinds[extension];
  return kind ? [{ description: kind.description, accept: { [kind.type]: ['.' + extension] } }] : [];
}
