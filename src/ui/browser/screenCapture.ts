import { noFrame, type ScreenCapture, wholeScreen } from '../../app/platform/screenCapture';

// CaptureController todavía no está en los tipos del DOM. Solo lo tienen Chrome y Edge.
type FocusControl = { setFocusBehavior(behavior: 'no-focus-change'): void };
type WithController = { CaptureController?: new () => FocusControl };
// Tampoco screen.isExtended: true con varios monitores, false con uno y sin definir si no se sabe.
type ScreenCount = { isExtended?: boolean };

/**
 * «Capturar el juego» con getDisplayMedia: el usuario elige la ventana del juego, se toma un
 * fotograma y se corta la emisión enseguida. Null si cierra el selector.
 */
export const displayCapture: ScreenCapture = {
  async grab() {
    const Controller = (globalThis as WithController).CaptureController;
    const controller = Controller ? new Controller() : undefined;
    let stream: MediaStream;
    try {
      // El selector abre en las ventanas y sin la pestaña de Tai ni las pantallas enteras: con un
      // solo monitor, la pantalla entera es Tai, que está delante mientras se elige.
      const options = {
        video: { displaySurface: 'window' },
        audio: false,
        selfBrowserSurface: 'exclude',
        monitorTypeSurfaces: 'exclude',
        controller,
      } as DisplayMediaStreamOptions;
      stream = await navigator.mediaDevices.getDisplayMedia(options);
    } catch (error) {
      // Así avisan los navegadores de que se ha cerrado el selector sin elegir nada.
      if (error instanceof DOMException && error.name === 'NotAllowedError') {
        return null;
      }

      throw error;
    }

    // Chrome pone delante la ventana capturada; Tai se queda delante para enseñar lo leído.
    // Con la pantalla entera no hay nada que cambiar y lo rechaza.
    try {
      controller?.setFocusBehavior('no-focus-change');
    } catch {
      // Sin cambio de foco que evitar.
    }

    try {
      // Hay navegadores que dejan elegir la pantalla entera igualmente. Con un solo monitor no se lee:
      // saldría Tai leyéndose a sí mismo como si fuera la ficha.
      const surface = stream.getVideoTracks()[0]?.getSettings().displaySurface;
      if (surface === 'monitor' && (screen as ScreenCount).isExtended === false) {
        throw failure(wholeScreen, 'Se ha elegido la pantalla entera y solo hay un monitor.');
      }

      return await grabFrame(stream);
    } finally {
      for (const track of stream.getTracks()) {
        track.stop();
      }
    }
  },
};

// Una ventana minimizada, o un juego a pantalla completa mientras se está en el navegador, no manda
// fotogramas y play() no acabaría nunca: la pantalla se quedaría compartida y Tai sin decir nada.
// Pasado este tiempo se corta y se avisa.
const firstFrameMs = 5000;

async function grabFrame(stream: MediaStream): Promise<Blob> {
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.srcObject = stream;
  try {
    // Cuando play() termina ya hay fotograma y el vídeo sabe lo que mide.
    await Promise.race([
      video.play(),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(failure(noFrame, 'No ha llegado ninguna imagen de la ventana.')), firstFrameMs),
      ),
    ]);
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext('2d')?.drawImage(video, 0, 0);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((png) => (png ? resolve(png) : reject(new Error('El fotograma ha salido vacío.'))), 'image/png'),
    );
  } finally {
    video.pause();
    video.srcObject = null;
  }
}

// La página mira el nombre para contar qué ha pasado y qué hacer.
function failure(name: string, message: string): Error {
  return Object.assign(new Error(message), { name });
}
