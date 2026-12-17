// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { copyImage } from './clipboardImage';

const png = new Blob(['png'], { type: 'image/png' });

describe('copyImage', () => {
  let downloads: HTMLAnchorElement[];

  beforeEach(() => {
    downloads = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      downloads.push(this);
    });
    // jsdom no hace direcciones de blobs.
    Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:documento'), revokeObjectURL: vi.fn() });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    Reflect.deleteProperty(navigator, 'clipboard');
  });

  function clipboard(write: (items: { items: unknown }[]) => Promise<void>) {
    vi.stubGlobal('ClipboardItem', class {
      constructor(readonly items: unknown) {}
    });
    const clipboard = { write: vi.fn(write) };
    Object.defineProperty(navigator, 'clipboard', { value: clipboard, configurable: true });
    return clipboard;
  }

  it('falls back to download when the browser cannot copy images', async () => {
    expect(await copyImage(png, 'Informe TI Dario Fuentes #PLMX.png')).toBe('downloaded');

    expect(downloads).toHaveLength(1);
    expect(downloads[0]!.download).toBe('Informe TI Dario Fuentes #PLMX.png');
    expect(downloads[0]!.href).toBe('blob:documento');
  });

  it('falls back to download when the copy is refused', async () => {
    clipboard(() => Promise.reject(new DOMException('Document is not focused.', 'NotAllowedError')));

    expect(await copyImage(Promise.resolve(png))).toBe('downloaded');

    expect(downloads.map((link) => link.download)).toEqual(['documento.png']);
  });

  it('copies the image when the clipboard takes it', async () => {
    const { write } = clipboard(() => Promise.resolve());

    expect(await copyImage(png)).toBe('copied');

    expect(downloads).toHaveLength(0);
    expect(write.mock.calls[0]![0][0].items).toEqual({ 'image/png': png });
  });
});
