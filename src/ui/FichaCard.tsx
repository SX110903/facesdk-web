import { useEffect, useId, useMemo, useRef } from 'react';
import { Box } from '../core/ocr/ocrPage';
import type { RgbaImage } from '../core/ocr/rgbaImage';
import type { EditableField } from '../app/viewModels/editableField';
import type { MainViewModel } from '../app/viewModels/mainViewModel';
import { cropImage } from '../ocr/decode';
import { classes } from './binding';
import { paintImage } from './browser/canvas';
import { Check, Labeled, TextInput } from './fields';

// Cuánto se amplía el trozo de la captura y cuánto margen lleva alrededor, en altos del texto.
const zoom = 3;
const margin = 0.4;

/** «Datos de la ficha»: lo leído, para corregirlo antes de copiar. */
export function FichaCard({ main }: { main: MainViewModel }) {
  const field = (editable: EditableField) => <FichaInput field={editable} capture={main.capture} />;
  return (
    <section className="card ficha" aria-labelledby="ficha-title">
      <div className="card-head">
        <h2 id="ficha-title" className="section">
          Datos de la ficha
        </h2>
        <p className="hint">Corrige lo que haga falta; los mensajes se actualizan solos.</p>
      </div>

      <div className="ficha-grid">
        {field(main.name)}
        {field(main.code)}
        {field(main.age)}
        <Gender main={main} />
        {field(main.ethnicity)}
        {field(main.residence)}
        <div className="ficha-counts">
          {field(main.activeByC)}
          {field(main.bolos)}
          {field(main.arrests)}
          <div className="photo-missing">
            <Check
              checked={main.photoMissing}
              onChange={(checked) => (main.photoMissing = checked)}
              title="Márcalo si en la ficha sale «Editar ficha» en vez de la foto: el /me no comparará la foto con el fotograma."
            >
              La ficha no carga la foto
            </Check>
          </div>
        </div>
      </div>
    </section>
  );
}

function FichaInput({ field, capture }: { field: EditableField; capture: RgbaImage | null }) {
  const note = useId();
  return (
    <div className="ficha-field">
      <Labeled label={field.label}>
        <TextInput
          value={field.value}
          onValue={(value) => (field.value = value)}
          review={field.needsReview}
          title={field.note ?? undefined}
          aria-describedby={field.note !== null ? note : undefined}
        />
      </Labeled>
      <Source field={field} capture={capture} />
      {field.note !== null && (
        <p id={note} className="note">
          {field.note}
        </p>
      )}
    </div>
  );
}

function Gender({ main }: { main: MainViewModel }) {
  const note = useId();
  const { gender } = main;
  return (
    <div className="ficha-field">
      <fieldset className="field" aria-describedby={gender.note !== null ? note : undefined}>
        <legend className="label">Género</legend>
        <div className={classes('segmented', gender.needsReview && 'review')} title={gender.note ?? undefined}>
          <label className="segment">
            <input type="radio" name="gender" checked={main.isMale} onChange={() => (main.isMale = true)} />
            Masculino
          </label>
          <label className="segment">
            <input type="radio" name="gender" checked={main.isFemale} onChange={() => (main.isFemale = true)} />
            Femenino
          </label>
        </div>
      </fieldset>
      <Source field={gender} capture={main.capture} />
      {gender.note !== null && (
        <p id={note} className="note">
          {gender.note}
        </p>
      )}
    </div>
  );
}

/**
 * El trozo de la captura del que salió el dato, ampliado y sin suavizar, para comparar letra a
 * letra. El modelo solo da el recuadro del código y el de lo que hay que revisar.
 */
function Source({ field, capture }: { field: EditableField; capture: RgbaImage | null }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const { source } = field;
  const crop = useMemo(() => {
    if (capture === null || source === null) {
      return null;
    }

    const pad = source.height * margin;
    return cropImage(capture, new Box(source.x - pad, source.y - pad, source.width + 2 * pad, source.height + 2 * pad));
  }, [capture, source]);

  useEffect(() => {
    if (crop !== null && canvas.current !== null) {
      paintImage(canvas.current, crop);
    }
  }, [crop]);

  if (crop === null) {
    return null;
  }

  return (
    <canvas
      ref={canvas}
      className="zoom"
      width={crop.width}
      height={crop.height}
      style={{ width: crop.width * zoom }}
      role="img"
      aria-label={`${field.label}, tal como sale en la captura`}
    />
  );
}
