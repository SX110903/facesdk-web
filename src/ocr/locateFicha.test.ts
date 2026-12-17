import { createCanvas, type Canvas } from '@napi-rs/canvas';
import { describe, expect, it } from 'vitest';
import { BarLeft, BarWidth, FichaImage, LastPanelBottom } from '../../bench/corpus/fichaImage';
import { fromCanvas, loadRgba } from '../../bench/nodeOcr';
import type { Box } from '../core/ocr/ocrPage';
import { locateFicha } from './locateFicha';

// Un fotograma de 1920 x 1080 oscuro y con ruido de color, como el juego de noche.
function noisyFrame(seed: number): Canvas {
  const canvas = createCanvas(1920, 1080);
  const context = canvas.getContext('2d');
  const frame = context.createImageData(1920, 1080);
  let state = seed;
  for (let i = 0; i < frame.data.length; i += 4) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    frame.data[i] = state & 63;
    frame.data[i + 1] = (state >>> 8) & 63;
    frame.data[i + 2] = (state >>> 16) & 63;
    frame.data[i + 3] = 255;
  }

  context.putImageData(frame, 0, 0);
  return canvas;
}

function expectNear(actual: Box | null, expected: readonly [number, number, number, number]): void {
  expect(actual).not.toBeNull();
  const edges = [actual!.x, actual!.y, actual!.right, actual!.bottom];
  const wanted = [expected[0], expected[1], expected[0] + expected[2], expected[1] + expected[3]];
  edges.forEach((edge, i) => expect(Math.abs(edge - wanted[i]!), `borde ${i}: ${edge} y no ${wanted[i]}`).toBeLessThanOrEqual(4));
}

describe('locateFicha', () => {
  it('finds the ficha in a 1920x1080 frame', () => {
    const frame = noisyFrame(7);
    frame.getContext('2d').drawImage(new FichaImage({ alertIcons: true }).toCanvas(), 300, 200);
    const image = fromCanvas(frame);

    const started = performance.now();
    const area = locateFicha(image);
    const elapsed = performance.now() - started;

    expectNear(area, [300 + BarLeft, 200, BarWidth, LastPanelBottom]);
    expect(elapsed).toBeLessThan(20);
  });

  it('stops at the edges of the ficha when the game around it has its grays', () => {
    const frame = createCanvas(1920, 1080);
    const context = frame.getContext('2d');
    // Cielo azulado con el brillo de la franja del título y, justo debajo de la ficha, edificios grises.
    context.fillStyle = 'rgb(37, 33, 69)';
    context.fillRect(0, 0, 1920, 1080);
    context.fillStyle = 'rgb(30, 30, 40)';
    context.fillRect(0, 600, 1920, 480);
    context.drawImage(new FichaImage().toCanvas(), 300, 140);

    expectNear(locateFicha(fromCanvas(frame)), [300 + BarLeft, 140, BarWidth, LastPanelBottom]);
  });

  it('finds the ficha of the example capture', async () => {
    const area = locateFicha(await loadRgba('bench/corpus/ficha-ejemplo.png'));

    expectNear(area, [6, 0, 1144, 426]);
  });

  it('finds a smaller ficha without the window title', () => {
    const ficha = new FichaImage({ brokenPhoto: true, scale: 0.75 }).toCanvas();
    const frame = noisyFrame(11);
    // Sin la franja del título: la captura empieza en la barra.
    frame.getContext('2d').drawImage(ficha, 0, 33, ficha.width, ficha.height - 33, 640, 500, ficha.width, ficha.height - 33);

    expectNear(locateFicha(fromCanvas(frame)), [640 + 0.75 * BarLeft, 500, 0.75 * BarWidth, 0.75 * LastPanelBottom - 33]);
  });

  it('returns null without the bar', () => {
    const frame = noisyFrame(3);
    const context = frame.getContext('2d');
    // La ficha sin su barra: los rótulos ámbar y la franja del panel no son la barra.
    context.drawImage(new FichaImage({ scale: 1.5 }).toCanvas(), 0, 150, 1777, 540, 100, 300, 1777, 540);

    expect(locateFicha(fromCanvas(frame))).toBeNull();
  });

  it('returns null for an image without a ficha', () => {
    const canvas = createCanvas(800, 600);
    const context = canvas.getContext('2d');
    context.fillStyle = 'rgb(255, 193, 7)';
    // Un cartel amarillo del juego, más alto que la barra y sin la ficha oscura debajo.
    context.fillRect(100, 100, 400, 120);

    expect(locateFicha(fromCanvas(canvas))).toBeNull();
  });
});
