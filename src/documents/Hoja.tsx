import { useLayoutEffect, useRef, useState } from 'react';
import './sheet.css';

// Lo que tienen en común las hojas de los documentos, como Hoja.axaml: el membrete, el texto
// que se escribe sobre el propio papel, los adornos y la firma; y las casillas, listas e iconos
// de la web que dibuja la solicitud.

const hidden = { visibility: 'hidden' } as const;

// La firma ocupa este ancho; un nombre más largo se encoge para caber, como en su Viewbox.
const signatureWidth = 320;

// La firma va en Caveat. Se pide ya para que, cuando se mida una firma, la letra esté cargada o
// fonts.ready espere a que lo esté; si no, la firma se mediría con otra letra y no se volvería a medir.
void globalThis.document?.fonts?.load('40px Caveat').catch(() => undefined);

/** El sello y el nombre de la Fiscalía, sobre su filete granate. */
export function Letterhead() {
  return (
    <div className="membrete">
      <img src="/img/sello.png" alt="" width={64} height={64} />
      <div>
        <div className="organismo">FISCALÍA DEL DISTRITO</div>
        <div className="condado">CONDADO DE LOS SANTOS</div>
      </div>
    </div>
  );
}

export interface ValueProps {
  value: string;
  /** Con él, el texto se escribe en la propia hoja; sin él, sale tal cual, como en la imagen. */
  edit?: (value: string) => void;
  /** La pista del campo vacío. En la imagen no se ve, pero ocupa su sitio como en escritorio. */
  hint?: string;
  /** Admite saltos de línea. */
  multiline?: boolean;
  /** Se guarda al salir del campo y no letra a letra: lo que va a los ajustes. */
  lazy?: boolean;
  /** El nombre del campo cuando no lo pone una etiqueta alrededor. */
  label?: string;
  className?: string;
}

/**
 * Un texto de la hoja. Al editarlo, el campo va encima del propio texto, que es el que da el
 * tamaño: así la hoja mide lo mismo en pantalla que en la imagen.
 */
export function Value({ value, edit, hint, multiline = false, lazy = false, label, className }: ValueProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const text = draft ?? value;

  return (
    <span className={className ? `valor ${className}` : 'valor'}>
      {text === '' && hint && (
        <span className="pista" aria-hidden style={edit ? undefined : hidden}>
          {hint}
        </span>
      )}
      {/* Un salto al final abre renglón en el campo; en el texto, solo si le sigue algo. */}
      <span className="texto" aria-hidden={edit ? true : undefined}>
        {text.endsWith('\n') ? `${text}\u200b` : text}
      </span>
      {edit && (
        <textarea
          rows={1}
          value={text}
          aria-label={label}
          spellCheck={false}
          onChange={(event) => {
            const next = multiline ? event.target.value : event.target.value.replace(/\r?\n/g, ' ');
            if (lazy) {
              setDraft(next);
            } else {
              edit(next);
            }
          }}
          onBlur={() => {
            if (draft !== null && draft !== value) {
              edit(draft);
            }

            setDraft(null);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !multiline && !event.nativeEvent.isComposing) {
              event.preventDefault();
            }
          }}
        />
      )}
    </span>
  );
}

/** El filete con su rombo que va antes de la firma. */
export function Ornament({ top }: { top: number }) {
  return (
    <div className="adorno" style={{ marginTop: top }}>
      <span />
      <span className="rombo" />
      <span />
    </div>
  );
}

/** El filete más tenue, con tres rombos, que cierra la firma. */
export function TripleOrnament({ top }: { top: number }) {
  return (
    <div className="adorno triple" style={{ marginTop: top }}>
      <span />
      <span className="rombos">
        <span className="rombo" />
        <span className="rombo" />
        <span className="rombo" />
      </span>
      <span />
    </div>
  );
}

export interface SignatureProps {
  top: number;
  /** Quien firma: va con letra de mano sobre la línea y, debajo, con su cargo. */
  name: string;
  role: string;
  size?: number;
  /** Falta quien firme: la línea se queda a medio tono. */
  pending: boolean;
  /** Si se avisa con «Pendiente de firma»; la solicitud solo lo hace en pantalla. */
  showPending?: boolean;
}

export function Signature({ top, name, role, size = 40, pending, showPending = true }: SignatureProps) {
  const handwriting = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const node = handwriting.current!;
    const fit = () => {
      const width = node.offsetWidth;
      node.style.transform = width > signatureWidth ? `scale(${signatureWidth / width})` : '';
    };

    fit();
    // Con Caveat recién cargada el nombre mide otra cosa. Se mide antes de que la imagen siga
    // adelante porque esta también espera a fonts.ready.
    void document.fonts?.ready.then(fit);

    // Una hoja montada sin mostrar mide cero hasta que se ve.
    if (typeof ResizeObserver !== 'function') {
      return undefined;
    }

    const observer = new ResizeObserver(fit);
    observer.observe(node);
    return () => observer.disconnect();
  }, [name, size]);

  return (
    <div className={pending ? 'firma pendiente' : 'firma'} style={{ marginTop: top }}>
      <div className="firma-nombre">
        <span ref={handwriting} className="rubrica" style={{ fontSize: size }}>
          {name}
        </span>
        {pending && showPending && <span className="sin-firma">Pendiente de firma</span>}
      </div>
      <div className="firma-linea">
        <span />
        <span />
        <span />
      </div>
      <div className="etiqueta cargo">{role}</div>
      <div className="firmante">{name}</div>
    </div>
  );
}

/** Un valor que se escribe o se elige de una lista, como los desplegables de la web. La flecha solo sale en pantalla. */
export function Choice({ options, ...props }: ValueProps & { options: readonly string[] }) {
  const { edit, label } = props;
  return (
    <span className="lista">
      <Value {...props} />
      {edit && (
        <span className="flecha">
          <svg width={10} height={6} viewBox="0 0 10 6" aria-hidden>
            <path d="M1,1 L5,5 L9,1" fill="none" stroke="currentColor" strokeWidth={1.5} />
          </svg>
          <select value="" aria-label={label} onChange={(event) => edit(event.target.value)}>
            <option value="" disabled hidden />
            {options.map((option) => (
              <option key={option}>{option}</option>
            ))}
          </select>
        </span>
      )}
    </span>
  );
}

export interface CheckProps {
  label: string;
  checked: boolean;
  /** Lo que separa la casilla del texto. */
  indent?: number;
  /** Recibe «true» o «false». Sin él, la casilla se dibuja y no se puede marcar. */
  edit?: (value: string) => void;
}

/** La casilla de la web: gris y blanca sin marcar, granate con la marca blanca al marcarla. */
export function Check({ label, checked, indent = 8, edit }: CheckProps) {
  return (
    <label className={checked ? 'marca marcada' : 'marca'}>
      <span className="caja">
        {checked && (
          <svg width={13} height={13} viewBox="0 0 13 13" aria-hidden>
            <path d="M2.2,6.4 L4.8,9 L9.8,2.9" fill="none" stroke="#fff" strokeWidth={1.9} />
          </svg>
        )}
      </span>
      <span style={{ marginLeft: indent }}>{label}</span>
      {edit && <input type="checkbox" checked={checked} onChange={(event) => edit(String(event.target.checked))} />}
    </label>
  );
}

/**
 * Un icono de Lucide, que son de trazo: se dibujan en su cuadrícula de 24 y se ajustan al tamaño.
 * En la imagen el icono es una imagen aparte que no hereda el color: el que salga en ella lo lleva puesto.
 */
export function Icon({ path, size = 16, color = 'currentColor' }: { path: string; size?: number; color?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d={path} />
    </svg>
  );
}
