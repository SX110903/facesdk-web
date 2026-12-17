import { createCanvas, type Canvas } from '@napi-rs/canvas';
import { describe, expect, it } from 'vitest';
import { BarHeight, BarLeft, BarTop, BarWidth, FichaImage, LastPanelBottom } from '../../bench/corpus/fichaImage';
import { fromCanvas, loadRgba } from '../../bench/nodeOcr';
import type { Box } from '../core/ocr/ocrPage';
import { RgbaImage } from '../core/ocr/rgbaImage';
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

// La misma imagen con cada canal pasado por curve, como un filtro del juego o una captura HDR.
function toned(image: RgbaImage, curve: (value: number) => number): RgbaImage {
  const data = image.data.map((value, i) => (i % 4 === 3 ? value : curve(value)));
  return new RgbaImage(image.width, image.height, data);
}

function expectNear(actual: Box | undefined, expected: readonly [number, number, number, number]): void {
  expect(actual).toBeDefined();
  const edges = [actual!.x, actual!.y, actual!.right, actual!.bottom];
  const wanted = [expected[0], expected[1], expected[0] + expected[2], expected[1] + expected[3]];
  edges.forEach((edge, i) => expect(Math.abs(edge - wanted[i]!), `borde ${i}: ${edge} y no ${wanted[i]}`).toBeLessThanOrEqual(4));
}

describe('locateFicha', () => {
  it('finds the ficha in a 1920x1080 frame', () => {
    const frame = noisyFrame(7);
    frame.getContext('2d').drawImage(new FichaImage({ alertIcons: true }).toCanvas(), 300, 200);

    expectNear(locateFicha(fromCanvas(frame))?.area, [300 + BarLeft, 200, BarWidth, LastPanelBottom]);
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

    expectNear(locateFicha(fromCanvas(frame))?.area, [300 + BarLeft, 140, BarWidth, LastPanelBottom]);
  });

  it('finds the ficha of the example capture', async () => {
    const located = locateFicha(await loadRgba('bench/corpus/ficha-ejemplo.png'));

    expectNear(located?.area, [6, 0, 1144, 426]);
    expect(located?.barBottom).toBe(99);
  });

  it.each([
    ['gamma 1.1', (v: number) => 255 * (v / 255) ** 1.1],
    ['contrast 1.05', (v: number) => 128 + 1.05 * (v - 128)],
    ['gamma 0.8', (v: number) => 255 * (v / 255) ** 0.8],
  ])('finds the whole example ficha with a game filter (%s)', async (_filter, curve) => {
    // Los paneles quedaban fuera del gris esperado y el recorte se quedaba en la barra.
    const capture = toned(await loadRgba('bench/corpus/ficha-ejemplo.png'), curve);

    expectNear(locateFicha(capture)?.area, [6, 0, 1144, 426]);
  });

  it('keeps the photo column when the game covers one end of the bar', () => {
    const frame = noisyFrame(5);
    const context = frame.getContext('2d');
    context.drawImage(new FichaImage().toCanvas(), 500, 300);
    // El chat del juego, oscuro y translúcido, sobre los primeros 300 px de la barra.
    context.fillStyle = 'rgba(0, 0, 0, 0.5)';
    context.fillRect(300, 200, 506, 100 + BarTop + BarHeight + 6);

    expectNear(locateFicha(fromCanvas(frame))?.area, [500 + BarLeft, 300, BarWidth, LastPanelBottom]);
  });

  it.each([
    ['black at 90 %', 'rgba(0, 0, 0, 0.9)', 300],
    ['a notification card at 90 %', 'rgba(20, 20, 24, 0.9)', 300],
    ['black at 80 % on the right end', 'rgba(0, 0, 0, 0.8)', 1300],
  ])('keeps the whole ficha under a box that leaves the bar as dark as the window (%s)', (_box, color, x) => {
    const frame = noisyFrame(5);
    const context = frame.getContext('2d');
    context.drawImage(new FichaImage().toCanvas(), 500, 300);
    context.fillStyle = color;
    context.fillRect(x, 200, 506, 100 + BarTop + BarHeight + 6);

    const located = locateFicha(fromCanvas(frame));
    expectNear(located?.area, [500 + BarLeft, 300, BarWidth, LastPanelBottom]);
    expect(Math.abs(located!.barWidth - BarWidth)).toBeLessThanOrEqual(4);
  });

  it.each([
    ['black', 'rgb(0, 0, 0)'],
    ['a notification card', 'rgb(35, 35, 40)'],
  ])('keeps the photo column under an opaque box over one end of the bar (%s)', (_box, color) => {
    const frame = noisyFrame(5);
    const context = frame.getContext('2d');
    context.drawImage(new FichaImage().toCanvas(), 500, 300);
    // Tapa los primeros 280 px de la barra y deja ver la foto y el nombre.
    context.fillStyle = color;
    context.fillRect(300, 200, 486, 100 + BarTop + BarHeight + 6);

    // Junto a la barra los dos lados parecen el fondo de la ventana, pero bajo ella solo sigue por
    // la izquierda: por la derecha no se alarga y lo que haya del juego allí no entra.
    const located = locateFicha(fromCanvas(frame));
    expectNear(located?.area, [500 + BarLeft, 300, BarWidth, LastPanelBottom]);
    expect(located?.unknownEnd).toBe(false);
  });

  it.each([
    ['black', 'rgb(0, 0, 0)', BarWidth],
    ['a notification card', 'rgb(35, 35, 40)', BarWidth],
    // Casi del color del fondo: no se sabe qué lado tapa y se alarga también hasta el borde derecho.
    ['a card almost as dark as the window', 'rgb(28, 28, 28)', 1920 - 500 - BarLeft],
  ])('does not widen the wrong end when the box goes below the bar and the game is as dark as the window (%s)', (_box, color, width) => {
    const frame = createCanvas(1920, 1080);
    const context = frame.getContext('2d');
    context.fillStyle = 'rgb(20, 20, 22)';
    context.fillRect(0, 0, 1920, 1080);
    context.drawImage(new FichaImage().toCanvas(), 500, 300);
    context.fillStyle = color;
    context.fillRect(300, 200, 486, 100 + BarTop + BarHeight + 60);

    // Bajo la barra el fondo de la ventana no sigue por el lado tapado y por el otro lo parece el
    // juego: lo que decide es el margen de la ventana junto a cada extremo.
    const located = locateFicha(fromCanvas(frame));
    expectNear(located?.area, [500 + BarLeft, 300, width, LastPanelBottom]);
    expect(located?.unknownEnd).toBe(width !== BarWidth);
  });

  it.each([
    ['gamma 1.8', (v: number) => 255 * (v / 255) ** 1.8],
    ['contrast 1.3', (v: number) => 128 + 1.3 * (v - 128)],
  ])('does not stop at the bar when a strong filter hides the panels (%s)', (_filter, curve) => {
    const frame = noisyFrame(13);
    frame.getContext('2d').drawImage(new FichaImage().toCanvas(), 300, 200);

    // El gris de los paneles queda igual que el fondo y solo se ve la franja de color del primero.
    const area = locateFicha(toned(fromCanvas(frame), curve))!.area;
    expect(area.bottom).toBeGreaterThanOrEqual(200 + LastPanelBottom);
  });

  it('stops at the next ficha when two are pasted one under the other', () => {
    const canvas = createCanvas(1185, 864);
    const context = canvas.getContext('2d');
    context.drawImage(new FichaImage().toCanvas(), 0, 0);
    // Recortada 7 px por debajo del último panel y la otra justo debajo.
    context.drawImage(new FichaImage({ name: 'Ana Ruiz' }).toCanvas(), 0, LastPanelBottom + 7);

    expectNear(locateFicha(fromCanvas(canvas))?.area, [BarLeft, 0, BarWidth, LastPanelBottom]);
  });

  it('finds the title of a capture shrunk to half', () => {
    const frame = noisyFrame(9);
    frame.getContext('2d').drawImage(new FichaImage().toCanvas(), 301, 201);
    const half = createCanvas(960, 540);
    const context = half.getContext('2d');
    context.imageSmoothingQuality = 'high';
    context.drawImage(frame, 0, 0, 960, 540);

    // La barra empieza a media fila: la de encima sale mezclada con su amarillo.
    expectNear(locateFicha(fromCanvas(half))?.area, [(301 + BarLeft) / 2, 201 / 2, BarWidth / 2, LastPanelBottom / 2]);
  });

  it('finds a smaller ficha without the window title', () => {
    const ficha = new FichaImage({ brokenPhoto: true, scale: 0.75 }).toCanvas();
    const frame = noisyFrame(11);
    // Sin la franja del título: la captura empieza en la barra.
    frame.getContext('2d').drawImage(ficha, 0, 33, ficha.width, ficha.height - 33, 640, 500, ficha.width, ficha.height - 33);

    expectNear(locateFicha(fromCanvas(frame))?.area, [640 + 0.75 * BarLeft, 500, 0.75 * BarWidth, 0.75 * LastPanelBottom - 33]);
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
