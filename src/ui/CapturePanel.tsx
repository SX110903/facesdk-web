import { useEffect, useRef, useState } from 'react';
import type { MainViewModel } from '../app/viewModels/mainViewModel';
import { StatusKind } from '../app/viewModels/statusKind';
import { CaptureSource } from '../ocr/captureSource';
import { classes, perform } from './binding';
import { readClipboardImage } from './browser/clipboard';
import { type IconName, Icon } from './icons';

const statusIcons: Record<StatusKind, IconName> = {
  info: 'info',
  success: 'checkCircle',
  warning: 'warning',
  error: 'error',
};

/** La columna de la izquierda: la captura, cómo hacerla llegar y la barra de estado. */
export function CapturePanel({ main, dragging }: { main: MainViewModel; dragging: boolean }) {
  const picker = useRef<HTMLInputElement>(null);

  const pasteFromButton = async () => {
    let image: Blob | null;
    try {
      image = await readClipboardImage();
    } catch {
      main.showStatus('Este navegador no deja leer el portapapeles desde el botón. Pulsa Ctrl+V para pegar la captura.', StatusKind.Warning);
      return;
    }

    await main.pasteCommand.execute(image);
  };

  return (
    <section className="capture" aria-label="Captura de la ficha">
      <CaptureZone main={main} dragging={dragging} />

      <div className="capture-buttons">
        {main.canCaptureScreen && (
          <button
            type="button"
            className={classes('button wide', main.captureIsPrimary && 'primary')}
            onClick={() => perform(main, main.captureScreenAsync())}
            title="Elige la ventana del juego y leeré la ficha en cuanto la elijas. El juego tiene que estar en modo ventana o sin bordes."
          >
            <Icon name="crop" />
            Capturar el juego
          </button>
        )}
        <div className="capture-row">
          <button
            type="button"
            className={classes('button wide', main.pasteIsPrimary && 'primary')}
            disabled={!main.pasteCommand.canExecute(null)}
            onClick={() => perform(main, pasteFromButton())}
            title="Ctrl+V"
            aria-keyshortcuts="Control+V"
          >
            <Icon name="paste" />
            Pegar del portapapeles
          </button>
          <button type="button" className="button" onClick={() => picker.current?.click()} title="Elegir un archivo de imagen">
            <Icon name="open" />
            Abrir…
          </button>
          <input
            ref={picker}
            type="file"
            hidden
            accept={CaptureSource.extensions.join(',')}
            onChange={(event) => {
              const file = event.target.files?.[0];
              // Se vacía para que elegir otra vez el mismo archivo vuelva a leerlo.
              event.target.value = '';
              if (file !== undefined) {
                perform(main, main.loadFileAsync(file));
              }
            }}
          />
        </div>
      </div>

      <div className={classes('status', main.statusKind)} role="status">
        <Icon name={statusIcons[main.statusKind]} />
        <p>{main.status}</p>
      </div>
    </section>
  );
}

function CaptureZone({ main, dragging }: { main: MainViewModel; dragging: boolean }) {
  const downloading = main.ocrProgress !== null;
  return (
    <div className={classes('zone', !main.hasPreview && 'empty', dragging && 'dragging')}>
      {main.hasPreview ? (
        <Preview main={main} />
      ) : (
        <div className="zone-empty">
          <Icon name="image" size={40} />
          <p className="zone-title">Pega la captura con Ctrl+V</p>
          <p className="subtitle">o arrastra aquí el archivo</p>
        </div>
      )}

      {downloading ? (
        <div className="zone-footer">
          <div
            className="bar"
            role="progressbar"
            aria-label="Preparando el lector de texto"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(main.ocrProgress! * 100)}
          >
            <span style={{ width: `${main.ocrProgress! * 100}%` }} />
          </div>
          <p className="hint">Preparando el lector de texto (solo la primera vez)…</p>
        </div>
      ) : (
        main.isReading && (
          <div className="zone-footer">
            <div className="bar endless" role="progressbar" aria-label="Leyendo la ficha">
              <span />
            </div>
          </div>
        )
      )}
    </div>
  );
}

/** La captura tal como llegó y, encima, los recuadros de lo leído: en ámbar, lo que hay que revisar. */
function Preview({ main }: { main: MainViewModel }) {
  const url = useObjectUrl(main.preview);
  const { capture, sources } = main;
  return (
    <div className="preview">
      {url && <img src={url} alt="La captura de la ficha" draggable={false} />}
      {capture !== null && sources.size > 0 && (
        <svg viewBox={`0 0 ${capture.width} ${capture.height}`} preserveAspectRatio="xMidYMid meet" aria-hidden="true">
          {[...sources].map(([field, box]) => (
            <rect
              key={field}
              className={main.byField.get(field)?.needsReview ? 'review' : undefined}
              x={box.x}
              y={box.y}
              width={box.width}
              height={box.height}
            />
          ))}
        </svg>
      )}
    </div>
  );
}

// La dirección se crea en un efecto y se suelta al cambiar de imagen: así no se queda ninguna colgando.
function useObjectUrl(blob: Blob | null): string | undefined {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (blob === null) {
      setUrl(undefined);
      return;
    }

    const created = URL.createObjectURL(blob);
    setUrl(created);
    return () => URL.revokeObjectURL(created);
  }, [blob]);
  return url;
}
