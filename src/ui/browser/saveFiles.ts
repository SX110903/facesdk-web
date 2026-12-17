import type { SavedFile } from '../../app/dialogs/dialogs';
import { downloadBlob } from '../../documents/clipboardImage';

// Los selectores de archivos y carpetas no están en los tipos del DOM: solo los tienen Chrome y Edge.
type Writable = { write(data: Blob): Promise<void>; close(): Promise<void> };
type FileHandle = { createWritable(): Promise<Writable> };
type FolderHandle = { getFileHandle(name: string, options: { create: true }): Promise<FileHandle> };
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
 * elija. Donde el navegador no deja elegir, se descargan. False si cierra el selector.
 */
export async function saveFiles(files: readonly SavedFile[]): Promise<boolean> {
  const pickers = window as unknown as Pickers;
  try {
    if (files.length === 1 && pickers.showSaveFilePicker) {
      const [file] = files;
      await write(await pickers.showSaveFilePicker({ suggestedName: file.name, types: typesOf(file.name) }), file.blob);
      return true;
    }

    if (files.length > 1 && pickers.showDirectoryPicker) {
      const folder = await pickers.showDirectoryPicker({ id: 'documentos', mode: 'readwrite' });
      for (const file of files) {
        await write(await folder.getFileHandle(file.name, { create: true }), file.blob);
      }

      return true;
    }
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      return false;
    }

    // El selector solo se abre en el mismo clic: si dibujar los documentos ha tardado, ya no
    // deja y se descargan como en los navegadores que no lo tienen.
    if (!(error instanceof DOMException && (error.name === 'SecurityError' || error.name === 'NotAllowedError'))) {
      throw error;
    }
  }

  for (const file of files) {
    downloadBlob(file.blob, file.name);
  }

  return true;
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
