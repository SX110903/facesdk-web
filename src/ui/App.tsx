import { useState } from 'react';
import type { MainViewModel } from '../app/viewModels/mainViewModel';
import { useModel } from './binding';
import { CapturePanel } from './CapturePanel';
import { DialogHost } from './dialogs/DialogHost';
import { DocumentDialog, type DocumentKind } from './dialogs/DocumentDialog';
import type { PageDialogs } from './dialogs/pageDialogs';
import { FichaCard } from './FichaCard';
import { Header, Welcome } from './Header';
import { Icon } from './icons';
import { Messages } from './Messages';
import { usePageInput } from './pageInput';
import { ReportCard } from './ReportCard';
import { WarrantCard } from './WarrantCard';
import './theme.css';
import './controls.css';
import './inputs.css';
import './status.css';
import './page.css';
import './capture.css';
import './ficha.css';
import './messages.css';
import './documents.css';
import './dialogs.css';

/** La página entera, como MainWindow de escritorio, con sus documentos y sus preguntas encima. */
export function App({ main, dialogs }: { main: MainViewModel; dialogs: PageDialogs }) {
  useModel(main);
  const dragging = usePageInput(main);
  const [shown, setShown] = useState<DocumentKind | null>(null);

  return (
    <>
      <div className="page">
        <Header main={main} />
        <Welcome main={main} />
        <main className="columns">
          <CapturePanel main={main} dragging={dragging} />
          <div className="column">
            <FichaCard main={main} />
            <Messages main={main} />
            <ReportCard main={main} onView={() => setShown('report')} />
            {main.isWarrantNeeded && <WarrantCard main={main} onView={() => setShown('warrant')} />}
          </div>
        </main>
      </div>

      {shown !== null && <DocumentDialog main={main} kind={shown} onClose={() => setShown(null)} />}
      <DialogHost dialogs={dialogs} />

      {dragging && (
        <div className="drop-overlay" aria-hidden="true">
          <div className="drop-message">
            <Icon name="image" size={40} />
            <p className="zone-title">Suelta la captura para leerla</p>
          </div>
        </div>
      )}
    </>
  );
}
