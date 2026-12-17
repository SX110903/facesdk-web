import { type ComponentPropsWithRef, type ReactNode, useState } from 'react';
import { classes } from './binding';
import { Icon } from './icons';

type Bound = {
  value: string;
  onValue: (value: string) => void;
  /** Se guarda al salir del campo y no letra a letra, como UpdateSourceTrigger=LostFocus: lo que va a los ajustes. */
  lazy?: boolean;
  /** En ámbar: hay que revisarlo. */
  review?: boolean;
};

// Mientras se escribe en un campo «lazy», el texto vive aquí y el modelo no se entera hasta el blur.
function useDraft({ value, onValue, lazy }: Bound) {
  const [draft, setDraft] = useState<string | null>(null);
  return {
    value: draft ?? value,
    change: (next: string) => (lazy ? setDraft(next) : onValue(next)),
    commit: () => {
      if (draft !== null) {
        if (draft !== value) {
          onValue(draft);
        }

        setDraft(null);
      }
    },
  };
}

type InputProps = Bound & Omit<ComponentPropsWithRef<'input'>, 'value' | 'onChange'> & { quiet?: boolean };

export function TextInput({ value, onValue, lazy, review, quiet, className, onBlur, ...rest }: InputProps) {
  const draft = useDraft({ value, onValue, lazy });
  return (
    <input
      type="text"
      spellCheck={false}
      {...rest}
      className={classes('input', review && 'review', quiet && 'quiet', className)}
      value={draft.value}
      onChange={(event) => draft.change(event.target.value)}
      onBlur={(event) => {
        draft.commit();
        onBlur?.(event);
      }}
    />
  );
}

type AreaProps = Bound &
  Omit<ComponentPropsWithRef<'textarea'>, 'value' | 'onChange'> & {
    /** Una sola línea que parte el texto al llegar al borde: Intro no abre otra. */
    line?: boolean;
    long?: boolean;
    quiet?: boolean;
  };

export function TextArea({ value, onValue, lazy, review, line, long, quiet, className, onKeyDown, onBlur, ...rest }: AreaProps) {
  const draft = useDraft({ value, onValue, lazy });
  return (
    <textarea
      rows={line ? 1 : undefined}
      spellCheck={false}
      {...rest}
      className={classes('input', review && 'review', line && 'line', long && 'long', quiet && 'quiet', className)}
      value={draft.value}
      onChange={(event) => draft.change(line ? event.target.value.replace(/\r?\n/g, ' ') : event.target.value)}
      onBlur={(event) => {
        draft.commit();
        onBlur?.(event);
      }}
      onKeyDown={(event) => {
        if (line && event.key === 'Enter') {
          event.preventDefault();
        }

        onKeyDown?.(event);
      }}
    />
  );
}

/** Una casilla con el aspecto de escritorio. La de verdad sigue ahí para el teclado y los lectores de pantalla. */
export function Check({
  checked,
  onChange,
  children,
  title,
  strong,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  children: ReactNode;
  title?: string;
  strong?: boolean;
}) {
  return (
    <label className={classes('checkbox', strong && 'strong')} title={title}>
      <span className="box">
        <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />
        <Icon name="check" size={14} />
      </span>
      <span>{children}</span>
    </label>
  );
}

/** Una etiqueta encima de su campo. El campo va dentro: así la etiqueta le da nombre sin más. */
export function Labeled({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <label className={classes('field', className)}>
      <span className="label">{label}</span>
      {children}
    </label>
  );
}
