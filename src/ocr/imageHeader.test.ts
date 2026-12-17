import { describe, expect, it } from 'vitest';
import { ImageHeader } from './imageHeader';

function bytes(length: number, write: (view: DataView, data: Uint8Array) => void): Uint8Array {
  const data = new Uint8Array(length);
  write(new DataView(data.buffer), data);
  return data;
}

const ascii = (text: string): number[] => [...text].map((c) => c.charCodeAt(0));

describe('ImageHeader', () => {
  it('reads the size of a png from its header', () => {
    const header = bytes(40, (view, data) => {
      data.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
      view.setInt32(16, 1185);
      view.setInt32(20, 433);
    });

    expect(ImageHeader.tryReadSize(header)).toEqual({ width: 1185, height: 433 });
  });

  it('reads the size of a gif', () => {
    const header = bytes(40, (view, data) => {
      data.set(ascii('GIF89a'));
      view.setUint16(6, 640, true);
      view.setUint16(8, 480, true);
    });

    expect(ImageHeader.tryReadSize(header)).toEqual({ width: 640, height: 480 });
  });

  it('reads the size of a bmp even stored upside down', () => {
    const header = bytes(60, (view, data) => {
      data.set(ascii('BM'));
      view.setUint32(14, 40, true);
      view.setInt32(18, 800, true);
      view.setInt32(22, -600, true);
    });

    expect(ImageHeader.tryReadSize(header)).toEqual({ width: 800, height: 600 });
  });

  it('reads the size of a jpeg from its first frame segment', () => {
    // Un segmento APP0 de 16 bytes y después el SOF0 con alto y ancho.
    const data = bytes(64, (view, d) => {
      d.set([0xff, 0xd8, 0xff, 0xe0]);
      view.setUint16(4, 16);
      const sof = 2 + 2 + 16;
      d.set([0xff, 0xc0], sof);
      view.setUint16(sof + 2, 17);
      d[sof + 4] = 8;
      view.setUint16(sof + 5, 433);
      view.setUint16(sof + 7, 1185);
    });

    expect(ImageHeader.tryReadSize(data)).toEqual({ width: 1185, height: 433 });
  });

  it('reads the size of a lossless webp', () => {
    const data = bytes(40, (view, d) => {
      d.set(ascii('RIFF'));
      d.set(ascii('WEBP'), 8);
      d.set(ascii('VP8L'), 12);
      d[20] = 0x2f;
      view.setUint32(21, (1185 - 1) | ((433 - 1) << 14), true);
    });

    expect(ImageHeader.tryReadSize(data)).toEqual({ width: 1185, height: 433 });
  });

  it('does not guess the size of unknown data', () => {
    expect(ImageHeader.tryReadSize(new Uint8Array(40))).toBeNull();
    expect(ImageHeader.tryReadSize(new TextEncoder().encode('hola'))).toBeNull();
  });
});
