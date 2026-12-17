export interface ImageSize {
  readonly width: number;
  readonly height: number;
}

const PngSignature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/**
 * El tamaño de una imagen leyendo solo su cabecera, antes de decodificar nada: así una imagen
 * enorme se rechaza sin llegar a ocupar memoria.
 */
export class ImageHeader {
  static tryReadSize(data: Uint8Array): ImageSize | null {
    if (data.length < 30) {
      return null;
    }

    const view = new DataView(data.buffer, data.byteOffset, data.byteLength);

    if (startsWith(data, PngSignature)) {
      return { width: view.getInt32(16), height: view.getInt32(20) };
    }

    if (startsWith(data, ascii('GIF8'))) {
      return { width: view.getUint16(6, true), height: view.getUint16(8, true) };
    }

    if (startsWith(data, ascii('BM'))) {
      return view.getUint32(14, true) === 12
        ? { width: view.getUint16(18, true), height: view.getUint16(20, true) }
        : { width: view.getInt32(18, true), height: Math.abs(view.getInt32(22, true)) };
    }

    if (startsWith(data, ascii('RIFF')) && startsWith(data.subarray(8), ascii('WEBP'))) {
      return webpSize(data, view);
    }

    if (data[0] === 0xff && data[1] === 0xd8) {
      return jpegSize(data, view);
    }

    return null;
  }
}

// Un JPEG es una lista de segmentos; el tamaño está en el primer SOF (C0 a CF, menos C4, C8 y CC).
function jpegSize(data: Uint8Array, view: DataView): ImageSize | null {
  let i = 2;
  while (i + 9 < data.length) {
    if (data[i] !== 0xff) {
      return null;
    }

    const marker = data[i + 1]!;
    if (marker === 0xff) {
      i++;
      continue;
    }

    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { width: view.getUint16(i + 7), height: view.getUint16(i + 5) };
    }

    i += 2 + view.getUint16(i + 2);
  }

  return null;
}

function webpSize(data: Uint8Array, view: DataView): ImageSize | null {
  const chunk = data.subarray(12, 16);
  if (startsWith(chunk, ascii('VP8X'))) {
    return { width: uint24(data, 24) + 1, height: uint24(data, 27) + 1 };
  }

  if (startsWith(chunk, ascii('VP8L'))) {
    const bits = view.getUint32(21, true);
    return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 };
  }

  if (startsWith(chunk, ascii('VP8 '))) {
    return { width: view.getUint16(26, true) & 0x3fff, height: view.getUint16(28, true) & 0x3fff };
  }

  return null;
}

function uint24(data: Uint8Array, at: number): number {
  return data[at]! | (data[at + 1]! << 8) | (data[at + 2]! << 16);
}

function ascii(text: string): number[] {
  return [...text].map((c) => c.charCodeAt(0));
}

function startsWith(data: Uint8Array, prefix: readonly number[]): boolean {
  return prefix.every((byte, i) => data[i] === byte);
}
