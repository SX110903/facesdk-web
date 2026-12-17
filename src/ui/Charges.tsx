import { useRef } from 'react';
import type { PenalArticle } from '../core/penal/penalArticle';
import { ChargeSelection } from '../app/viewModels/chargeSelection';
import { ChargeViewModel } from '../app/viewModels/chargeViewModel';
import { keyOf, useModel } from './binding';
import { TextArea, TextInput } from './fields';
import { Icon } from './icons';

/** El buscador del Código Penal: Intro añade el primero de la lista. */
export function ChargeSearch({ charges }: { charges: ChargeSelection }) {
  useModel(charges);
  const search = useRef<HTMLInputElement>(null);

  // Al elegir uno, el botón desaparece de la lista: el foco vuelve al buscador para seguir escribiendo.
  const add = (article: PenalArticle) => {
    void charges.addCommand.execute(article);
    search.current?.focus();
  };

  return (
    <div className="charge-search">
      <TextInput
        ref={search}
        type="search"
        aria-label="Buscar en el Código Penal"
        placeholder="Busca el delito por nombre o por número: «robo», «8.7»…"
        value={charges.search}
        onValue={(value) => (charges.search = value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            charges.addFirstMatch();
          }
        }}
      />

      {charges.hasMatches && (
        <ul className="matches">
          {charges.matches.map((article) => (
            <li key={article.number}>
              <button type="button" className="button subtle match" title={article.sanction} onClick={() => add(article)}>
                <span className="match-number">Art. {article.number}</span>
                <span className="match-name">{article.name}</span>
                <span className="hint">{article.severityName}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {charges.nothingFound && (
        <div className="nothing-found">
          <p className="hint">No lo encuentro en el Código Penal que lleva Tai. Si el artículo es nuevo, añádelo a mano.</p>
          <button type="button" className="button subtle" onClick={() => void charges.addByHandCommand.execute()}>
            <Icon name="plus" size={13} />
            Añadir a mano
          </button>
        </div>
      )}
    </div>
  );
}

/** Los delitos elegidos, cada uno retocable: el código cambia sin aviso y la tabla de Tai puede quedarse atrás. */
export function ChargeList({ charges }: { charges: ChargeSelection }) {
  useModel(charges);
  return (
    <div className="charge-list">
      {charges.chosen.length > 0 && (
        <ol className="charges">
          {charges.chosen.map((charge) => (
            <ChargeRow key={keyOf(charge)} charge={charge} charges={charges} />
          ))}
        </ol>
      )}
      <div className="charge-foot">
        {!charges.nothingFound && (
          <button
            type="button"
            className="button subtle"
            title="Una fila en blanco para escribir un delito que el buscador no trae"
            onClick={() => void charges.addByHandCommand.execute()}
          >
            <Icon name="plus" size={13} />
            Añadir a mano
          </button>
        )}
        <span className="hint" title="El código cambia sin aviso: si un artículo no coincide con el vigente, corrígelo en su fila.">
          {ChargeSelection.source}
        </span>
      </div>
    </div>
  );
}

function ChargeRow({ charge, charges }: { charge: ChargeViewModel; charges: ChargeSelection }) {
  useModel(charge);
  const known = ChargeViewModel.severities.includes(charge.severity);
  return (
    <li className="row charge">
      <span className="position">{charge.number}</span>
      <TextArea
        line
        quiet
        className="charge-name"
        aria-label="Nombre del delito"
        placeholder="Nombre del delito"
        title="El delito, como debe salir en la solicitud"
        value={charge.name}
        onValue={(value) => (charge.name = value)}
      />
      <button
        type="button"
        className="button subtle only-icon"
        aria-label="Quitar este delito"
        title="Quitar este delito"
        onClick={() => void charges.removeCommand.execute(charge)}
      >
        <Icon name="close" size={12} />
      </button>
      <div className="charge-detail">
        <TextInput
          quiet
          className="charge-article"
          aria-label="La tipificación, con el documento y el artículo"
          placeholder="Código Penal, Art. …"
          title="La tipificación, con el documento y el artículo"
          value={charge.article}
          onValue={(value) => (charge.article = value)}
        />
        <select
          className="input quiet severity"
          aria-label="Gravedad"
          title="La gravedad que le da el Código Penal"
          value={charge.severity}
          onChange={(event) => (charge.severity = event.target.value)}
        >
          {charge.severity === '' && (
            <option value="" disabled>
              Gravedad
            </option>
          )}
          {!known && charge.severity !== '' && <option value={charge.severity}>{charge.severity}</option>}
          {ChargeViewModel.severities.map((severity) => (
            <option key={severity} value={severity}>
              {severity}
            </option>
          ))}
        </select>
      </div>
    </li>
  );
}
