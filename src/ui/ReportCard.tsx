import type { MainViewModel } from '../app/viewModels/mainViewModel';
import { classes, perform } from './binding';
import { Check, Labeled, TextArea, TextInput } from './fields';
import { fiscaliaLink } from './fiscalia';
import { Icon } from './icons';

/** «Informe TI»: quién firma y quién lo pide, lo de cada caso y cómo sacarlo de Tai. */
export function ReportCard({ main, onView }: { main: MainViewModel; onView: () => void }) {
  const { report } = main;
  return (
    <section className="document-section" aria-labelledby="report-title">
      <div className="section-head">
        <h2 id="report-title" className="section">
          Informe TI
        </h2>
        <p className="hint">La plantilla de fiscalia-documento, rellena con la ficha.</p>
      </div>

      <div className="card report">
        <div className="report-grid">
          <Labeled label="Agente resolutor">
            <TextInput
              lazy
              review={report.needsAgent}
              placeholder="Nombre [placa]"
              title="Tu nombre y placa, como «Nombre [placa]». Se guarda para la próxima vez."
              value={report.agent}
              onValue={(value) => (report.agent = value)}
            />
          </Labeled>
          <Labeled label="Solicitante" className="wide">
            <TextInput
              lazy
              placeholder="Nombre [placa]"
              title="Quién pide el reconocimiento. Se guarda para la próxima vez."
              value={report.requester}
              onValue={(value) => (report.requester = value)}
            />
          </Labeled>
          <Labeled label="Ticket">
            <TextInput placeholder="Extraordinario / 0147" value={report.ticket} onValue={(value) => (report.ticket = value)} />
          </Labeled>
          <Labeled label="Coincidencia (%)">
            <TextInput inputMode="numeric" placeholder="De 0 a 100" value={report.match} onValue={(value) => (report.match = value)} />
          </Labeled>
          <Labeled label="Enlace de los roles">
            <TextInput
              type="url"
              placeholder="Opcional"
              title="La captura de los roles subida a Imgur u otra web."
              value={report.rolesLink}
              onValue={(value) => (report.rolesLink = value)}
            />
          </Labeled>
          <Labeled label="Añadir observaciones" className="full">
            <TextArea
              placeholder="Opcional. Se añaden después de los datos de la ficha."
              value={report.additionalObservations}
              onValue={(value) => (report.additionalObservations = value)}
            />
          </Labeled>
        </div>

        <div className="actions">
          <button
            type="button"
            className={classes('button', main.reportIsPrimary && 'primary')}
            aria-disabled={report.isBusy}
            onClick={() => perform(main, report.copyCommand.execute())}
            title="Ctrl+5"
            aria-keyshortcuts="Control+5"
          >
            <Icon name="copy" />
            Copiar informe
          </button>
          <button
            type="button"
            className="button"
            aria-disabled={report.isBusy}
            onClick={() => perform(main, report.savePdfAsync())}
            title={'Guarda el informe como PDF de una página' + (main.isWarrantNeeded ? '' : ' (Ctrl+S)')}
          >
            <Icon name="document" />
            Guardar PDF…
          </button>
          <button type="button" className="button" onClick={onView}>
            <Icon name="image" />
            Ver informe
          </button>
          <a
            className="button"
            href={fiscaliaLink(report)}
            target="_blank"
            rel="noopener noreferrer"
            title="Abre la plantilla de fiscalia-documento con los datos de este informe"
          >
            <Icon name="documents" />
            Abrir en Fiscalía
          </a>
        </div>
        <p className="hint">
          Copiado sale como imagen para pegar con Ctrl+V. En «Ver informe» puedes cambiar cualquier campo o la foto.
        </p>
      </div>

      <div className="card warrant-toggle">
        <Check
          strong
          checked={main.isWarrantNeeded}
          onChange={(checked) => (main.isWarrantNeeded = checked)}
          title="Además del informe, prepara la Solicitud de Orden de Busca y Captura de la misma persona."
        >
          Es para una Búsqueda y Captura
        </Check>
        <p className="hint">Tai prepara también la solicitud y guarda los dos PDF juntos.</p>
      </div>
    </section>
  );
}
