// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { displayCapture } from './screenCapture';

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it('si no llega ninguna imagen de la pantalla, deja de compartirla y avisa', async () => {
  vi.useFakeTimers();
  const track = { stop: vi.fn() };
  const stream = { getTracks: () => [track] } as unknown as MediaStream;
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getDisplayMedia: async () => stream } });
  // Como una ventana minimizada: el vídeo no empieza nunca.
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockReturnValue(new Promise<void>(() => {}));
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});

  const failed = expect(displayCapture.grab()).rejects.toThrow('No ha llegado ninguna imagen de la pantalla.');
  await vi.runAllTimersAsync();

  await failed;
  expect(track.stop).toHaveBeenCalled();
});
