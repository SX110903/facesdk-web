// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { noFrame, wholeScreen } from '../../app/platform/screenCapture';
import { displayCapture } from './screenCapture';

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

/** Lo que devuelve el selector: una emisión con su pista de vídeo, de una ventana o de la pantalla entera. */
function share(displaySurface: 'window' | 'monitor') {
  const track = { stop: vi.fn(), getSettings: () => ({ displaySurface }) };
  const stream = { getTracks: () => [track], getVideoTracks: () => [track] } as unknown as MediaStream;
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getDisplayMedia: async () => stream } });
  return track;
}

it('pide la ventana del juego y deja fuera la propia pestaña y las pantallas enteras', async () => {
  const getDisplayMedia = vi.fn(async (_options: unknown) => {
    throw new DOMException('Permission denied', 'NotAllowedError');
  });
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getDisplayMedia } });

  expect(await displayCapture.grab()).toBeNull();

  expect(getDisplayMedia.mock.calls[0][0]).toMatchObject({
    video: { displaySurface: 'window' },
    audio: false,
    selfBrowserSurface: 'exclude',
    monitorTypeSurfaces: 'exclude',
  });
});

it('con un solo monitor no lee la pantalla entera, que es Tai, y deja de compartirla', async () => {
  const track = share('monitor');
  Object.defineProperty(screen, 'isExtended', { configurable: true, value: false });
  const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockRejectedValue(new Error('Nadie debería mirar el vídeo.'));

  await expect(displayCapture.grab()).rejects.toMatchObject({ name: wholeScreen });

  expect(play).not.toHaveBeenCalled();
  expect(track.stop).toHaveBeenCalled();
});

it('si no llega ninguna imagen de la ventana, deja de compartirla y avisa', async () => {
  vi.useFakeTimers();
  const track = share('window');
  // Como un juego a pantalla completa mientras se está en el navegador: el vídeo no empieza nunca.
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockReturnValue(new Promise<void>(() => {}));
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});

  const failed = expect(displayCapture.grab()).rejects.toMatchObject({ name: noFrame });
  await vi.runAllTimersAsync();

  await failed;
  expect(track.stop).toHaveBeenCalled();
});
