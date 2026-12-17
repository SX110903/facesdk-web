import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { browserClipboard } from './app/platform/clipboard';
import { SettingsSession } from './app/settings/settingsSession';
import { SettingsStore } from './app/settings/settingsStore';
import { MainViewModel } from './app/viewModels/mainViewModel';
import { decodeImage } from './ocr/decode';
import { engineStatus, onEngineProgress, readCapture, warmUpEngine } from './ocr/engine';
import { App } from './ui/App';
import { photoUrl } from './ui/browser/canvas';
import { renderDocument } from './ui/browser/renderDocument';
import { displayCapture } from './ui/browser/screenCapture';
import { PageDialogs } from './ui/dialogs/pageDialogs';

const dialogs = new PageDialogs();

// Al crear el modelo empieza a cargar el OCR: cuando llegue la primera captura, ya estará listo.
const main = new MainViewModel({
  engine: { read: readCapture, warmUp: warmUpEngine, onProgress: onEngineProgress, status: engineStatus },
  // Solo donde el navegador deja elegir una pantalla o una ventana (no en móviles ni sin HTTPS).
  screen: typeof navigator.mediaDevices?.getDisplayMedia === 'function' ? displayCapture : null,
  decode: decodeImage,
  settings: new SettingsSession(new SettingsStore()),
  clipboard: browserClipboard,
  dialogs,
  render: renderDocument,
  photoUrl,
});

// Como «Nuevo documento», cerrar o recargar la pestaña pregunta antes de tirar lo escrito que aún
// no ha salido de Tai. Sin nada pendiente se va sin preguntar.
window.addEventListener('beforeunload', (event) => {
  if (main.hasPendingWork) {
    event.preventDefault();
    // Los navegadores que aún no hacen caso de preventDefault preguntan con esto.
    event.returnValue = true;
  }
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App main={main} dialogs={dialogs} />
  </StrictMode>,
);
