import { useEffect, useRef } from 'react';
import type { MainViewModel } from '../app/viewModels/mainViewModel';
import type { RoleLineViewModel } from '../app/viewModels/roleLineViewModel';
import { classes, perform } from './binding';
import { Icon } from './icons';

/** «Mensajes para el chat»: los cuatro, «Copiar siguiente» y por cuál se va. */
export function Messages({ main }: { main: MainViewModel }) {
  const next = main.lines.find((line) => line.isNext);
  const canCopyNext = next !== undefined && !main.isReading;
  const row = useRef<HTMLDivElement>(null);

  // Tras leer una ficha, la fila de «Copiar siguiente» a la vista: en una ventana estrecha o baja
  // queda debajo de la ficha. Si ya se ve, no se mueve nada.
  useEffect(() => {
    if (main.fichasRead > 0) {
      row.current?.scrollIntoView({ block: 'nearest' });
    }
  }, [main.fichasRead]);

  return (
    <section className="messages" aria-labelledby="messages-title">
      <div className="section-head">
        <h2 id="messages-title" className="section">
          Mensajes para el chat
        </h2>
        <p className="hint">Cópialos en orden y pégalos en el juego. También con Ctrl+1 a Ctrl+4.</p>
      </div>

      <div className="copy-next" ref={row}>
        <button
          type="button"
          className={classes('button', canCopyNext && 'primary')}
          aria-disabled={!canCopyNext}
          onClick={() => perform(main, main.copyNext())}
          aria-keyshortcuts="Space"
        >
          <Icon name="copy" />
          Copiar siguiente
          <kbd className="key">Espacio</kbd>
        </button>
        <span className="dots" role="img" aria-label={`${main.copiedLines.size} de ${main.lines.length} copiados`}>
          {main.lines.map((line) => (
            <span key={line.number} className={classes('dot', main.copiedLines.has(line.number) && 'done', line.isNext && 'next')} />
          ))}
        </span>
      </div>

      <div className="message-list">
        {main.lines.map((line) => (
          <MessageCard key={line.number} main={main} line={line} />
        ))}
      </div>
    </section>
  );
}

function MessageCard({ main, line }: { main: MainViewModel; line: RoleLineViewModel }) {
  // Si es el siguiente pero le falta un dato, o se está leyendo otra captura, no destaca: está apagado.
  const canCopy = line.copyCommand.canExecute();
  return (
    <article className={classes('card message', line.isNext && 'next')} aria-label={`Mensaje ${line.number}`}>
      <span className={classes('command', line.isDo && 'do')}>{line.command}</span>
      <div className="message-body">
        <p className="message-text">{line.text}</p>
        {!line.isReady && <p className="missing-hint">{line.missingHint}</p>}
      </div>
      <div className="message-actions">
        <button
          type="button"
          className={classes('button copy', line.isNext && canCopy && 'primary', line.justCopied && 'copied')}
          aria-disabled={!canCopy}
          onClick={() => perform(main, line.copyCommand.execute())}
          title={line.shortcut}
          aria-keyshortcuts={`Control+${line.number}`}
        >
          {line.justCopied ? (
            <>
              <Icon name="check" size={15} />
              Copiado
            </>
          ) : (
            <>
              <Icon name="copy" size={15} />
              Copiar {line.number}
            </>
          )}
        </button>
        <span className="length">{line.length} caracteres</span>
      </div>
      {/* Uno por mensaje: copiar el 2 mientras el 1 aún sale como copiado también se anuncia. */}
      <p className="visually-hidden" aria-live="polite">
        {line.justCopied ? `Mensaje ${line.number} copiado.` : ''}
      </p>
    </article>
  );
}
