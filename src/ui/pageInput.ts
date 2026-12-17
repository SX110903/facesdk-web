import { useEffect, useState } from 'react';
import type { MainViewModel } from '../app/viewModels/mainViewModel';
import { perform } from './binding';
import { photoDialog } from './dialogs/DocumentDialog';

const textInputs = new Set(['text', 'search', 'url', 'tel', 'email', 'password', 'number']);
const interactive =
  'a[href], button, input, select, textarea, summary, [contenteditable], [role="button"], [role="checkbox"], ' +
  '[role="radio"], [role="switch"], [role="tab"], [role="link"], [role="menuitem"], [role="option"]';

/** Donde se escribe texto: ahí Ctrl+V pega el texto y Espacio escribe un espacio, como siempre. */
export function isEditable(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }

  return (
    target.isContentEditable === true ||
    target instanceof HTMLTextAreaElement ||
    (target instanceof HTMLInputElement && textInputs.has(target.type))
  );
}

/** Lo que ya hace algo con Espacio: escribir, pulsar un botón, marcar una casilla. */
export function isInteractive(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest(interactive) !== null;
}

/**
 * El atajo de una tecla, o null si la tecla no es de Tai y hace lo de siempre. clicked es el
 * control que ha recibido el foco con un clic, si lo hay.
 */
export function shortcutFor(event: KeyboardEvent, main: MainViewModel, clicked: EventTarget | null): (() => Promise<void>) | null {
  const onlyCtrl = event.ctrlKey && !event.altKey && !event.shiftKey && !event.metaKey;
  // Las cifras de arriba cuentan por la tecla: en AZERTY, Ctrl+1 escribe «&». Las del teclado
  // numérico, solo con Bloq Num: sin él son flechas, Inicio o Fin, y en un campo mueven el cursor.
  const [, row, digit] = /^(Digit|Numpad)([1-6])$/.exec(event.code) ?? [];
  if (onlyCtrl && digit !== undefined && (row === 'Digit' || event.key === digit)) {
    // Mantenida, la tecla se repite: con la primera basta.
    if (event.repeat) {
      return async () => {};
    }

    return digit === '5'
      ? () => main.report.copyCommand.execute()
      : digit === '6'
        ? () => main.copyWarrantAsync()
        : () => main.copyLineCommand.execute(digit);
  }

  // Ctrl+S guarda el PDF que toca en vez de la página entera, que es lo que haría el navegador.
  if (onlyCtrl && event.key.toLowerCase() === 's') {
    return event.repeat ? async () => {} : () => main.saveAsync();
  }

  const plain = !event.ctrlKey && !event.altKey && !event.shiftKey && !event.metaKey;
  if (plain && event.key === ' ' && !keepsSpace(event.target, clicked)) {
    // Sobre el control del clic es de Tai aunque no quede nada que copiar: si no, el navegador lo
    // volvería a pulsar. Mantenida copia uno solo, y las repeticiones tampoco llegan al control,
    // que se pulsaría al soltarla.
    if (isInteractive(event.target) || main.lines.some((line) => line.isNext)) {
      return event.repeat ? async () => {} : () => main.copyNext();
    }
  }

  return null;
}

// Espacio escribe en los campos y pulsa el control al que se ha llegado con el teclado, como
// siempre, para quien no usa el ratón. Tras un clic, el foco se queda en el botón y Espacio lo
// volvería a pulsar (otra vez el selector de la pantalla o el de archivos) en vez de copiar.
function keepsSpace(target: EventTarget | null, clicked: EventTarget | null): boolean {
  return isEditable(target) || (isInteractive(target) && target !== clicked);
}

/**
 * Lo que la página recibe fuera de los campos: los atajos, Ctrl+V con una captura y los archivos
 * que se sueltan en ella. Devuelve si se está arrastrando un archivo encima, para el aviso.
 */
export function usePageInput(main: MainViewModel): boolean {
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    // Cada elemento que cruza el archivo avisa al entrar y al salir: está encima mientras queden entradas.
    let depth = 0;
    // Con qué se ha llegado al control que tiene el foco: el que lo recibe justo tras pulsar el
    // ratón es de un clic. Al volver de otra ventana, el navegador le devuelve el foco al mismo
    // control y sigue contando como clic; con el tabulador a otro, deja de contar.
    let pointing = false;
    let clicked: EventTarget | null = null;

    const onPointerDown = () => {
      pointing = true;
    };

    const onFocusIn = (event: FocusEvent) => {
      if (pointing) {
        clicked = event.target;
      } else if (event.target !== clicked) {
        clicked = null;
      }
    };

    const onKeyDown = (event: KeyboardEvent) => {
      pointing = false;
      if (event.defaultPrevented || event.isComposing || openDialogs().length > 0) {
        return;
      }

      const action = shortcutFor(event, main, clicked);
      if (action !== null) {
        event.preventDefault();
        perform(main, action());
      }
    };

    // Como en escritorio, Ctrl+V lee la captura salvo que se esté escribiendo en un campo y lo
    // copiado sea texto. Lo que se pega en un diálogo es cosa del diálogo.
    const onPaste = (event: ClipboardEvent) => {
      if (event.defaultPrevented || insideDialog(event.target)) {
        return;
      }

      const data = event.clipboardData;
      const image = Array.from(data?.files ?? []).find((file) => file.type.startsWith('image/')) ?? null;
      if (openDialogs().length > 0) {
        if (image !== null && reportDialogAlone()) {
          event.preventDefault();
          perform(main, main.report.usePhotoAsync(async () => image));
        }

        return;
      }

      const hasText = Array.from(data?.types ?? []).includes('text/plain');
      if (isEditable(event.target) && (hasText || image === null)) {
        return;
      }

      event.preventDefault();
      perform(main, main.pasteAsync(image));
    };

    const onDragEnter = (event: DragEvent) => {
      if (carriesFiles(event)) {
        depth++;
        setDragging(openDialogs().length === 0 && singleFile(event));
      }
    };

    const onDragLeave = (event: DragEvent) => {
      if (carriesFiles(event)) {
        depth = Math.max(0, depth - 1);
        if (depth === 0) {
          setDragging(false);
        }
      }
    };

    // Sin esto, el navegador abre en la pestaña el archivo que se suelta y la página se pierde.
    const onDragOver = (event: DragEvent) => {
      if (carriesFiles(event)) {
        event.preventDefault();
        event.dataTransfer!.dropEffect = openDialogs().length === 0 && singleFile(event) ? 'copy' : 'none';
      }
    };

    // Como en escritorio, se suelta una sola imagen; con el informe abierto, es su foto.
    const onDrop = (event: DragEvent) => {
      depth = 0;
      setDragging(false);
      if (!carriesFiles(event)) {
        return;
      }

      event.preventDefault();
      const files = event.dataTransfer!.files;
      if (insideDialog(event.target) || files.length !== 1) {
        return;
      }

      if (openDialogs().length === 0) {
        perform(main, main.loadFileAsync(files[0]));
      } else if (reportDialogAlone()) {
        perform(main, main.report.usePhotoAsync(async () => files[0]));
      }
    };

    const listeners = [
      ['pointerdown', onPointerDown],
      ['focusin', onFocusIn],
      ['keydown', onKeyDown],
      ['paste', onPaste],
      ['dragenter', onDragEnter],
      ['dragleave', onDragLeave],
      ['dragover', onDragOver],
    ] as const;
    for (const [type, listener] of listeners) {
      document.addEventListener(type, listener as EventListener);
    }
    // Al bajar, no al subir: lo que se suelta en un documento no sigue hasta aquí, y la cuenta de
    // entradas se quedaría sin cerrar con el aviso puesto para siempre.
    document.addEventListener('drop', onDrop, true);

    return () => {
      for (const [type, listener] of listeners) {
        document.removeEventListener(type, listener as EventListener);
      }
      document.removeEventListener('drop', onDrop, true);
    };
  }, [main]);

  return dragging;
}

function openDialogs(): HTMLDialogElement[] {
  return Array.from(document.querySelectorAll('dialog[open]'));
}

function insideDialog(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest('dialog') !== null;
}

// Con el informe abierto y nada más encima, lo que llega a la página es para su foto.
function reportDialogAlone(): boolean {
  const open = openDialogs();
  return open.length === 1 && open[0].matches(photoDialog);
}

function carriesFiles(event: DragEvent): boolean {
  return Array.from(event.dataTransfer?.types ?? []).includes('Files');
}

// Mientras se arrastra solo se sabe cuántos archivos son, no cuáles: el tipo se mira al soltar.
function singleFile(event: DragEvent): boolean {
  const items = event.dataTransfer?.items;
  return items === undefined || Array.from(items).filter((item) => item.kind === 'file').length === 1;
}
