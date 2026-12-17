import { createCanvas, type Canvas } from '@napi-rs/canvas';
import { describe, expect, it } from 'vitest';
import { BarHeight, BarLeft, BarTop, BarWidth, FichaImage, LastPanelBottom, ValuesRight } from '../../bench/corpus/fichaImage';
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

    // El logo no se ve, así que lo tapado es el extremo izquierdo; junto al derecho se ve el margen
    // de la ventana. Por la derecha no se alarga y lo que haya del juego allí no entra.
    const located = locateFicha(fromCanvas(frame));
    expectNear(located?.area, [500 + BarLeft, 300, BarWidth, LastPanelBottom]);
    expect(located?.unknownEnd).toBe(false);
  });

  it.each([
    ['white', 'rgb(240, 240, 240)'],
    ['dark gray', 'rgb(40, 40, 40)'],
    ['red', 'rgb(200, 40, 30)'],
  ])('does not take a %s icon of the game next to the box for the logo', (_icon, color) => {
    const frame = noisyFrame(5);
    const context = frame.getContext('2d');
    context.drawImage(new FichaImage().toCanvas(), 500, 300);
    context.fillStyle = 'rgb(0, 0, 0)';
    context.fillRect(300, 200, 486, 100 + BarTop + BarHeight + 6);
    // Un icono redondo de 36 px sobre la barra, a 8 px del recuadro: tapa tanto como el logo.
    context.fillStyle = color;
    context.beginPath();
    context.arc(786 + 8 + 18, 300 + BarTop + BarHeight / 2, 18, 0, 2 * Math.PI);
    context.fill();

    const located = locateFicha(fromCanvas(frame));
    expectNear(located?.area, [500 + BarLeft, 300, BarWidth, LastPanelBottom]);
    expect(located?.unknownEnd).toBe(false);
  });

  it('keeps the values and warns when a warm filter takes the blue out of the logo and a box the color of the window covers the right end', () => {
    const frame = noisyFrame(5);
    const context = frame.getContext('2d');
    context.drawImage(new FichaImage().toCanvas(), 500, 300);
    context.fillStyle = 'rgb(18, 18, 18)';
    context.fillRect(500 + BarLeft + BarWidth - 150, 200, 400, 100 + BarTop + BarHeight + 6);
    // Un filtro de modo noche sobre toda la imagen: el azul al 70 %. La barra sigue amarilla, pero el
    // logo ya no es azul, y el recuadro no se distingue del margen: no se sabe qué extremo falta.
    const image = fromCanvas(frame);
    const night = new RgbaImage(image.width, image.height, image.data.map((value, i) => (i % 4 === 2 ? value * 0.7 : value)));

    const located = locateFicha(night);
    expect(located?.area.x).toBeLessThanOrEqual(500 + BarLeft + 4);
    expect(located?.area.right).toBeGreaterThanOrEqual(500 + BarLeft + BarWidth - 4);
    expect(located?.unknownEnd).toBe(true);
  });

  it.each([
    ['black', 'rgb(0, 0, 0)'],
    ['a notification card', 'rgb(35, 35, 40)'],
    ['a card almost as dark as the window', 'rgb(28, 28, 28)'],
  ])('does not widen the wrong end when the box goes below the bar and the game is as dark as the window (%s)', (_box, color) => {
    const frame = createCanvas(1920, 1080);
    const context = frame.getContext('2d');
    context.fillStyle = 'rgb(20, 20, 22)';
    context.fillRect(0, 0, 1920, 1080);
    context.drawImage(new FichaImage().toCanvas(), 500, 300);
    context.fillStyle = color;
    context.fillRect(300, 200, 486, 100 + BarTop + BarHeight + 60);

    // Bajo la barra el fondo de la ventana no sigue por el lado tapado y por el otro lo parece el
    // juego, y un recuadro casi del color del fondo no se distingue del margen: lo que decide es el logo.
    const located = locateFicha(fromCanvas(frame));
    expectNear(located?.area, [500 + BarLeft, 300, BarWidth, LastPanelBottom]);
    expect(located?.unknownEnd).toBe(false);
  });

  it.each([
    ['black at 90 %', 'rgba(0, 0, 0, 0.9)'],
    ['the color of the window', 'rgb(18, 18, 18)'],
  ])('keeps the photo column under a card on the bar with a chat box further out (%s)', (_card, color) => {
    const frame = createCanvas(1920, 1080);
    const context = frame.getContext('2d');
    context.fillStyle = 'rgb(20, 20, 22)';
    context.fillRect(0, 0, 1920, 1080);
    context.drawImage(new FichaImage().toCanvas(), 500, 300);
    // El chat baja muy por debajo de la barra y acaba 80 px antes que la tarjeta, que tapa los
    // primeros 280 px de la barra y apenas baja de ella: debajo, el fondo no sigue por ningún lado.
    context.fillStyle = 'rgba(0, 0, 0, 0.6)';
    context.fillRect(0, 200, 500 + BarLeft + 200, 100 + BarTop + BarHeight + 150);
    context.fillStyle = color;
    context.fillRect(300, 200, 206 + 280, 100 + BarTop + BarHeight + 6);

    const located = locateFicha(fromCanvas(frame));
    expectNear(located?.area, [500 + BarLeft, 300, BarWidth, LastPanelBottom]);
    expect(located?.unknownEnd).toBe(false);
  });

  it.each([
    ['black at 90 %', 'rgba(0, 0, 0, 0.9)'],
    ['dark brown', 'rgb(30, 18, 10)'],
  ])('keeps the values when the capture starts at the bar and a box covers its right end (%s)', (_box, color) => {
    const frame = createCanvas(1500, 700);
    const context = frame.getContext('2d');
    context.fillStyle = 'rgb(60, 50, 70)';
    context.fillRect(0, 0, 1500, 700);
    // A la izquierda de la barra no hay margen que mirar, y el recuadro la deja tan apagada como el
    // fondo de la ventana: junto a ella parece el margen. Pero el logo se ve.
    context.drawImage(new FichaImage().toCanvas(), -BarLeft, 100);
    context.fillStyle = color;
    context.fillRect(BarWidth - 150, 0, 400, 100 + BarTop + BarHeight + 6);

    const located = locateFicha(fromCanvas(frame));
    expectNear(located?.area, [0, 100, BarWidth, LastPanelBottom]);
    expect(located?.unknownEnd).toBe(false);
  });

  it.each([
    ['black at 90 %', 'rgba(0, 0, 0, 0.9)'],
    ['dark brown', 'rgb(30, 18, 10)'],
  ])('keeps the photo column when the capture ends at the bar and a box covers its left end (%s)', (_box, color) => {
    const frame = createCanvas(500 + BarLeft + BarWidth + 1, 1080);
    const context = frame.getContext('2d');
    context.fillStyle = 'rgb(20, 20, 22)';
    context.fillRect(0, 0, frame.width, 1080);
    context.drawImage(new FichaImage().toCanvas(), 500, 300);
    // Junto al extremo derecho no hay margen que mirar, y junto al izquierdo el recuadro parece el
    // margen. Lo tapado es el izquierdo, porque el logo no se ve.
    context.fillStyle = color;
    context.fillRect(300, 200, 206 + 280, 100 + BarTop + BarHeight + 6);

    const located = locateFicha(fromCanvas(frame));
    expectNear(located?.area, [500 + BarLeft, 300, BarWidth, LastPanelBottom]);
    expect(located?.unknownEnd).toBe(false);
  });

  it('keeps the values when a yellow light of the game touches the window at the height of the bar', () => {
    const frame = createCanvas(1920, 1080);
    const context = frame.getContext('2d');
    context.fillStyle = 'rgb(28, 32, 50)';
    context.fillRect(0, 0, 1920, 1080);
    context.drawImage(new FichaImage().toCanvas(), 500, 300);
    // Un cartel a 4 px de la ventana: la barra se lo come y a su izquierda ya no está el margen, sino
    // el cielo. Lo tapado es el extremo derecho, con un recuadro del color de la ventana.
    context.fillStyle = 'rgb(255, 205, 40)';
    context.fillRect(486, 340, 10, 64);
    context.fillStyle = 'rgb(18, 18, 18)';
    context.fillRect(500 + BarLeft + BarWidth - 150, 200, 400, 100 + BarTop + BarHeight + 6);

    const located = locateFicha(fromCanvas(frame));
    expect(located?.area.x).toBeLessThanOrEqual(500 + BarLeft);
    expect(located?.area.right).toBeGreaterThan(500 + ValuesRight + 40);
    expect(located?.unknownEnd).toBe(false);
  });

  it('says so when the capture cuts the logo and a box the color of the window covers the right end', () => {
    const frame = createCanvas(1500, 700);
    const context = frame.getContext('2d');
    context.fillStyle = 'rgb(60, 50, 70)';
    context.fillRect(0, 0, 1500, 700);
    // La captura empieza a mitad del logo. Si aun así falta un trozo de barra, el recuadro de la
    // derecha puede taparla aunque junto a ella parezca verse el margen.
    context.drawImage(new FichaImage().toCanvas(), -40, 100);
    context.fillStyle = 'rgb(18, 18, 18)';
    context.fillRect(BarLeft + BarWidth - 40 - 150, 0, 400, 100 + BarTop + BarHeight + 6);

    const located = locateFicha(fromCanvas(frame));
    expect(located?.area.right).toBeGreaterThanOrEqual(BarLeft + BarWidth - 40);
    expect(located?.unknownEnd).toBe(true);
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
