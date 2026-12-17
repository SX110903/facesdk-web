import { type ComponentPropsWithoutRef, useLayoutEffect, useRef } from 'react';

type ModalProps = Omit<ComponentPropsWithoutRef<'dialog'>, 'onCancel' | 'onClose' | 'open'> & {
  /** Escape o cualquier otro cierre que no venga de la página: quien lo abrió decide qué hacer. */
  onDismiss: () => void;
};

/**
 * Un diálogo modal del navegador: lo de detrás queda inerte, el foco se queda dentro y Escape lo
 * cierra. Se abre al montarse y se cierra al desmontarse, antes de salir del documento: así el
 * foco vuelve a donde estaba.
 */
export function Modal({ onDismiss, children, ...rest }: ModalProps) {
  const dialog = useRef<HTMLDialogElement>(null);

  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);

  return (
    <dialog
      ref={dialog}
      {...rest}
      onCancel={(event) => {
        // Lo cierra la página al desmontarlo: así nunca queda un diálogo cerrado que la página cree abierto.
        event.preventDefault();
        onDismiss();
      }}
      onClose={(event) => {
        // El aviso de cierre llega después; si para entonces se ha vuelto a abrir, no era para este.
        if (event.target === event.currentTarget && !event.currentTarget.open) {
          onDismiss();
        }
      }}
    >
      {children}
    </dialog>
  );
}
