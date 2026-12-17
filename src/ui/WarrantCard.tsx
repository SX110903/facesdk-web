import type { EvidenceViewModel } from '../app/viewModels/evidenceViewModel';
import type { MainViewModel } from '../app/viewModels/mainViewModel';
import type { WarrantRequestViewModel } from '../app/viewModels/warrantRequestViewModel';
import { classes, keyOf, perform } from './binding';
import { ChargeList, ChargeSearch } from './Charges';
import { Check, Labeled, TextArea, TextInput } from './fields';
import { Icon } from './icons';

/** «Solicitud de Búsqueda y Captura»: con la persona del informe; lo demás es de cada causa. */
export function WarrantCard({ main, onView }: { main: MainViewModel; onView: () => void }) {
  const { warrant } = main;
  return (
    <section className="document-section" aria-labelledby="warrant-title">
      <div className="section-head">
        <h2 id="warrant-title" className="section">
          Solicitud de Búsqueda y Captura
        </h2>
        <p className="hint">Con la persona del informe; lo demás es de cada causa.</p>
      </div>

      <div className="card warrant">
        <div className="warrant-case">
          <Labeled label="Número de causa">
            <TextInput
              title="Como figura en la causa. El informe lo cita como investigación relacionada."
              value={warrant.caseNumber}
              onValue={(value) => (warrant.caseNumber = value)}
            />
          </Labeled>
          <Labeled label="Fiscal solicitante">
            <TextInput
              lazy
              review={warrant.needsProsecutor}
              placeholder="Nombre y apellidos"
              title="Quién firma la solicitud. Se guarda para la próxima vez."
              value={warrant.prosecutor}
              onValue={(value) => (warrant.prosecutor = value)}
            />
          </Labeled>
        </div>

        <Labeled label="Motivo y hechos">
          <TextArea
            long
            placeholder="Qué pasó, cuándo y dónde, y por qué se pide la detención."
            value={warrant.facts}
            onValue={(value) => (warrant.facts = value)}
          />
        </Labeled>

        <div className="group" role="group" aria-labelledby="charges-label">
          <span id="charges-label" className="label">
            Delitos
          </span>
          <ChargeSearch charges={warrant.charges} />
          <ChargeList charges={warrant.charges} />
        </div>

        <Evidence main={main} warrant={warrant} />

        {warrant.needsCorroboration && (
          <p className="attention">
            <Icon name="warning" />
            <span>
              El reconocimiento facial no es prueba autónoma: la identificación se debe corroborar con otros elementos.
              Marca al menos otra prueba y cuenta qué acredita.
            </span>
          </p>
        )}
        {!warrant.agreesWithRecognition && (
          <p className="attention">
            <Icon name="warning" />
            <span>
              El nombre o el código de la solicitud no son los del informe. Revísalos en «Ver solicitud» o en «Ver informe»
              para que los dos documentos nombren a la misma persona.
            </span>
          </p>
        )}

        <div className="actions">
          <button
            type="button"
            className={classes('button', main.saveBothIsPrimary && 'primary')}
            aria-disabled={main.report.isBusy || warrant.isBusy}
            onClick={() => perform(main, main.saveBothCommand.execute())}
            title="Guarda el Informe TI y la solicitud en la carpeta que elijas (Ctrl+S)"
          >
            <Icon name="documents" />
            Guardar los dos PDF…
          </button>
          <button type="button" className="button" onClick={onView}>
            <Icon name="image" />
            Ver solicitud
          </button>
          <button
            type="button"
            className="button"
            aria-disabled={warrant.isBusy}
            onClick={() => perform(main, warrant.copyCommand.execute())}
            title="Copia la solicitud como imagen para pegarla con Ctrl+V (Ctrl+6)"
          >
            <Icon name="copy" />
            Copiar solicitud
          </button>
        </div>
        <p className="hint">
          Si pegas otra ficha, la causa, los hechos y los delitos se quedan: una causa puede tener varios buscados. En «Ver
          solicitud» puedes cambiar cualquier otro campo.
        </p>
      </div>
    </section>
  );
}

function Evidence({ main, warrant }: { main: MainViewModel; warrant: WarrantRequestViewModel }) {
  return (
    <div className="group" role="group" aria-labelledby="evidence-label">
      <span id="evidence-label" className="label">
        Pruebas
      </span>
      <div className="evidence-kinds">
        {warrant.evidenceKinds.map((kind) => (
          <Check key={kind.name} checked={kind.isChecked} onChange={(checked) => (kind.isChecked = checked)}>
            {kind.name}
          </Check>
        ))}
      </div>
      <div className="evidence-list">
        {warrant.evidence.map((item) => (
          <EvidenceRow key={keyOf(item)} item={item} onRemove={() => perform(main, warrant.removeEvidenceCommand.execute(item))} />
        ))}
      </div>
    </div>
  );
}

function EvidenceRow({ item, onRemove }: { item: EvidenceViewModel; onRemove: () => void }) {
  return (
    <div className="row evidence" role="group" aria-label={item.heading}>
      <div className="evidence-head">
        <span className="evidence-title">{item.heading}</span>
        {item.isRecognition && <span className="hint">La genera Tai y va siempre la primera</span>}
        {item.canRemove && (
          <button type="button" className="button subtle only-icon" aria-label="Quitar esta prueba" title="Quitar esta prueba" onClick={onRemove}>
            <Icon name="close" size={12} />
          </button>
        )}
      </div>
      <TextInput
        aria-label="Enlace donde está subida"
        placeholder="Enlace donde está subida"
        value={item.link}
        onValue={(value) => (item.link = value)}
      />
      <TextArea
        aria-label="Qué se ve o qué acredita"
        placeholder="Qué se ve o qué acredita"
        value={item.description.value}
        onValue={(value) => (item.description.value = value)}
      />
    </div>
  );
}
