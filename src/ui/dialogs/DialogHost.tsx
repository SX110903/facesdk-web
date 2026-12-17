import { useId } from 'react';
import type { Confirmation } from '../../app/dialogs/confirmation';
import { ChargesDatum } from '../../app/viewModels/chargesDatum';
import type { MissingDataViewModel } from '../../app/viewModels/missingDataViewModel';
import { TextDatum } from '../../app/viewModels/textDatum';
import { keyOf, useModel } from '../binding';
import { ChargeList, ChargeSearch } from '../Charges';
import { Labeled, TextArea, TextInput } from '../fields';
import { Modal } from './Modal';
import type { PageDialogs } from './pageDialogs';

/** Enseña la pregunta que esté esperando, una cada vez. */
export function DialogHost({ dialogs }: { dialogs: PageDialogs }) {
  useModel(dialogs);
  const request = dialogs.current;
  if (request === null) {
    return null;
  }

  const answer = (value: boolean) => dialogs.answer(value);
  return request.kind === 'confirm' ? (
    <ConfirmDialog key={keyOf(request)} confirmation={request.confirmation} onAnswer={answer} />
  ) : (
    <MissingDataDialog key={keyOf(request)} missing={request.data} onAnswer={answer} />
  );
}

/** Una pregunta de seguir o no. El foco empieza en no seguir, que es lo que no pierde nada. */
function ConfirmDialog({ confirmation, onAnswer }: { confirmation: Confirmation; onAnswer: (answer: boolean) => void }) {
  const id = useId();
  return (
    <Modal className="modal confirm" aria-labelledby={`${id}-title`} aria-describedby={`${id}-message`} onDismiss={() => onAnswer(false)}>
      <h2 id={`${id}-title`} className="section">
        {confirmation.title}
      </h2>
      <p id={`${id}-message`} className="subtitle">
        {confirmation.message}
      </p>
      <div className="modal-buttons">
        <button type="button" className="button subtle" onClick={() => onAnswer(false)}>
          {confirmation.cancel}
        </button>
        <button type="button" className="button primary" onClick={() => onAnswer(true)}>
          {confirmation.accept}
        </button>
      </div>
    </Modal>
  );
}

/** Lo que le falta a un documento, todo junto. Hasta aceptar, nada pasa al documento. */
function MissingDataDialog({ missing, onAnswer }: { missing: MissingDataViewModel; onAnswer: (answer: boolean) => void }) {
  useModel(missing);
  const id = useId();
  return (
    <Modal className="modal missing" aria-labelledby={`${id}-title`} onDismiss={() => onAnswer(false)}>
      <form
        className="missing-form"
        onSubmit={(event) => {
          event.preventDefault();
          if (missing.isComplete) {
            onAnswer(true);
          }
        }}
      >
        <p className="hint">{missing.windowTitle}</p>
        <h2 id={`${id}-title`} className="section">
          {missing.title}
        </h2>
        <p className="subtitle">{missing.subtitle}</p>
        <div className="missing-data">
          {missing.data.map((datum) =>
            datum instanceof ChargesDatum ? (
              <ChargesField key={keyOf(datum)} datum={datum} />
            ) : datum instanceof TextDatum ? (
              <TextField key={keyOf(datum)} datum={datum} />
            ) : null,
          )}
        </div>
        <div className="modal-buttons">
          <button type="button" className="button subtle" onClick={() => onAnswer(false)}>
            Ahora no
          </button>
          <button type="submit" className="button primary" disabled={!missing.isComplete}>
            {missing.accept}
          </button>
        </div>
      </form>
    </Modal>
  );
}

// El navegador pone el foco en el primer campo del diálogo al abrirlo, como la ventana de escritorio.
function TextField({ datum }: { datum: TextDatum }) {
  useModel(datum);
  const change = (value: string) => (datum.value = value);
  return (
    <Labeled label={datum.label}>
      {datum.hasChoices ? (
        <select className="input" value={datum.value} onChange={(event) => change(event.target.value)}>
          {datum.value === '' && (
            <option value="" disabled>
              Elige uno
            </option>
          )}
          {datum.choices!.map((choice) => (
            <option key={choice} value={choice}>
              {choice}
            </option>
          ))}
        </select>
      ) : datum.isLong ? (
        <TextArea long placeholder={datum.hint} value={datum.value} onValue={change} />
      ) : (
        <TextInput placeholder={datum.hint} value={datum.value} onValue={change} />
      )}
    </Labeled>
  );
}

function ChargesField({ datum }: { datum: ChargesDatum }) {
  return (
    <div className="group" role="group" aria-label={datum.label}>
      <span className="label">{datum.label}</span>
      <ChargeSearch charges={datum.charges} />
      <ChargeList charges={datum.charges} />
    </div>
  );
}
