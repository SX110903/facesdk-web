// Genera el corpus del banco de pruebas del OCR: fichas dibujadas con datos conocidos, en las formas
// en que llegan las capturas. Uso: npx tsx bench/corpus/generate.ts
import { copyFileSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createCanvas, type Canvas } from '@napi-rs/canvas';
import {
  BarHeight,
  BarLeft,
  BarTop,
  BarWidth,
  FichaHeight,
  FichaImage,
  LastPanelBottom,
  PhotoLeft,
  PhotoSide,
  PhotoTop,
  ValuesRight,
  type FichaImageInit,
} from './fichaImage';

const Count = 40;
const Seed = 20261217;
const out = join(import.meta.dirname, 'out');

/** Lo que tiene que leer el OCR, con los nombres de Ficha. */
export interface Truth {
  readonly name: string;
  readonly code: string;
  readonly sex: 'male' | 'female';
  readonly age: number;
  readonly ethnicity: string;
  readonly residence: string;
  readonly activeByC: number;
  readonly bolos: number;
  readonly arrests: number;
  readonly photoLoaded: boolean;
}

/**
 * png: tal cual; small: reducida al 75 %, como en una pantalla pequeña; large: con zoom de 1,5;
 * jpeg: calidad 60; frame: dentro de una pantalla de 1920 x 1080. Las demás son las capturas con las
 * que fallaba el OCR: tight, recortada a mano con el borde derecho pegado a los valores; edge, con la
 * ventana cortada por el borde de la pantalla; half y half-jpeg, una pantalla reducida a la mitad;
 * tonal, con un filtro del juego (gamma 1,1 o contraste 1,05); occluded, con un recuadro translúcido
 * del juego sobre un extremo de la barra.
 */
export type Variant = 'png' | 'small' | 'large' | 'jpeg' | 'frame' | 'tight' | 'edge' | 'half' | 'half-jpeg' | 'tonal' | 'occluded';

export interface CorpusEntry {
  readonly file: string;
  readonly variant: Variant;
  readonly ficha: string;
  readonly truth: Truth;
  /** Dónde tiene que encontrar la ficha locateFicha (de la franja del título al final del último panel), [x, y, ancho, alto]. */
  readonly area?: readonly [number, number, number, number];
  /** Dónde está la foto, [x, y, lado], para comprobar el recorte que va al informe. */
  readonly photo: readonly [number, number, number];
}

const maleNames = ['Iker', 'Hugo', 'Pablo', 'Tomas', 'Dario', 'Bruno', 'Oscar', 'Ivan', 'Bosco', 'Ruben', 'Gonzalo', 'Mateo'];
const femaleNames = ['Marta', 'Lucia', 'Ines', 'Sara', 'Olga', 'Irene', 'Berta', 'Noelia', 'Itziar', 'Carmen', 'Ona', 'Begoña'];
const surnames = ['Soto', 'Vidal', 'Ferrer', 'Ortega', 'Nuñez', 'Robles', 'Gil', 'Peña', 'Cano', 'Iglesias', 'Bermudez', 'Quintero', 'Oliva', 'Ibarra'];
const ethnicities = [
  ['Caucásico', 'Caucásica'],
  ['Afroamericano', 'Afroamericana'],
  ['Hispano', 'Hispana'],
  ['Asiático', 'Asiática'],
  ['Árabe', 'Árabe'],
];
const residences = [
  'Chamber', 'Adams', 'Rancho', 'Davis', 'Strawberry', 'Mirror Park', 'Del Perro', 'Vinewood Hills', 'Rockford Hills',
  'Paleto Bay', 'Sandy Shores', 'Little Seoul', 'Vespucci Canals', 'El Burro Heights', 'Murrieta Heights',
  'Great Chaparral', 'Tataviam Mountains', 'West Vinewood Boulevard', 'Grand Senora Desert',
];
// Los códigos de las fichas son cuatro letras. Se cargan las que el OCR confunde con cifras
// (O, I, B, S, Z, G) o entre sí (O, Q, D).
const confusable = 'OQDIBSZG';
const codeCharacters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

/** mulberry32: el mismo corpus en cada ejecución. */
function random(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const next = random(Seed);
const pick = <T>(items: ArrayLike<T>): T => items[Math.floor(next() * items.length)]!;
const chance = (probability: number): boolean => next() < probability;
// Las variantes que se añadieron después tiran de otra serie: así las de antes salen igual que siempre.
const more = random(Seed + 1);

// Casi siempre una cifra y muchas veces 0, como en las fichas de verdad.
function count(): number {
  return chance(0.35) ? 0 : chance(0.75) ? 1 + Math.floor(next() * 9) : 10 + Math.floor(next() * 30);
}

function code(): string {
  const characters = Array.from({ length: 4 }, () => pick(chance(0.45) ? confusable : codeCharacters));
  return '#' + characters.join('');
}

function randomFicha(): { init: FichaImageInit; truth: Truth } {
  const female = chance(0.4);
  const name = `${pick(female ? femaleNames : maleNames)} ${pick(surnames)}`;
  const ethnicity = pick(ethnicities)[female ? 1 : 0]!;
  const truth: Truth = {
    name,
    code: code(),
    sex: female ? 'female' : 'male',
    age: 18 + Math.floor(next() * 55),
    ethnicity,
    residence: pick(residences),
    activeByC: count(),
    bolos: count(),
    arrests: count(),
    photoLoaded: !chance(0.25),
  };

  const init: FichaImageInit = {
    name: truth.name,
    code: truth.code,
    gender: female ? 'Femenino' : 'Masculino',
    residence: truth.residence,
    age: String(truth.age),
    ethnicity: truth.ethnicity,
    activeByC: String(truth.activeByC),
    bolos: String(truth.bolos),
    arrests: String(truth.arrests),
    alertIcons: truth.activeByC + truth.bolos > 0 && chance(0.7),
    brokenPhoto: !truth.photoLoaded,
  };

  return { init, truth };
}

function scaled(canvas: Canvas, scale: number): Canvas {
  const small = createCanvas(Math.round(canvas.width * scale), Math.round(canvas.height * scale));
  const context = small.getContext('2d');
  context.imageSmoothingQuality = 'high';
  context.drawImage(canvas, 0, 0, small.width, small.height);
  return small;
}

/** Una pantalla del juego de noche: cielo, edificios con ventanas encendidas y el minimapa. */
function frame(rand = next): Canvas {
  const canvas = createCanvas(1920, 1080);
  const context = canvas.getContext('2d');
  const sky = context.createLinearGradient(0, 0, 0, 1080);
  sky.addColorStop(0, `rgb(${20 + rand() * 30}, ${25 + rand() * 30}, ${50 + rand() * 40})`);
  sky.addColorStop(1, `rgb(${60 + rand() * 60}, ${40 + rand() * 40}, ${30 + rand() * 40})`);
  context.fillStyle = sky;
  context.fillRect(0, 0, 1920, 1080);

  for (let i = 0; i < 40; i++) {
    const width = 60 + rand() * 200;
    const height = 200 + rand() * 700;
    const x = rand() * 1920;
    const shade = 15 + rand() * 40;
    context.fillStyle = `rgb(${shade}, ${shade}, ${shade + 10})`;
    context.fillRect(x, 1080 - height, width, height);
    for (let w = 0; w < 25; w++) {
      context.fillStyle = rand() < 0.5 ? 'rgb(230, 200, 120)' : 'rgb(150, 180, 220)';
      context.fillRect(x + rand() * (width - 8), 1080 - height + rand() * height, 6, 9);
    }
  }

  context.fillStyle = 'rgba(10, 10, 10, 0.8)';
  context.beginPath();
  context.arc(150, 930, 110, 0, 2 * Math.PI);
  context.fill();
  return canvas;
}

/** Otra copia con cada canal pasado por curve, como un filtro del juego o una captura HDR. */
function toned(canvas: Canvas, curve: (value: number) => number): Canvas {
  const copy = createCanvas(canvas.width, canvas.height);
  const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
  for (let i = 0; i < pixels.data.length; i += 4) {
    for (let c = 0; c < 3; c++) {
      pixels.data[i + c] = Math.round(curve(pixels.data[i + c]!));
    }
  }

  copy.getContext('2d').putImageData(pixels, 0, 0);
  return copy;
}

/** La misma ficha con el icono de alerta y ByC y BOLO distintos, que es cuando se cruzaban las filas. */
function withIcons(init: FichaImageInit, truth: Truth): { init: FichaImageInit; truth: Truth } {
  const activeByC = 1 + Math.floor(more() * 9);
  const bolos = (activeByC + 1 + Math.floor(more() * 9)) % 10;
  return {
    init: { ...init, activeByC: String(activeByC), bolos: String(bolos), alertIcons: true },
    truth: { ...truth, activeByC, bolos },
  };
}

/** Dónde quedan la ficha y su foto si se dibuja en (x, y) con la escala scale. */
function placed(x: number, y: number, scale = 1): Pick<CorpusEntry, 'area' | 'photo'> {
  return {
    area: [x + BarLeft * scale, y, BarWidth * scale, LastPanelBottom * scale],
    photo: [x + PhotoLeft * scale, y + PhotoTop * scale, PhotoSide * scale],
  };
}

function write(file: string, canvas: Canvas, quality?: number): void {
  writeFileSync(join(out, file), quality === undefined ? canvas.toBuffer('image/png') : canvas.toBuffer('image/jpeg', quality));
}

function generate(): CorpusEntry[] {
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });

  copyFileSync(join(import.meta.dirname, 'ficha-ejemplo.png'), join(out, 'ficha-ejemplo.png'));
  const entries: CorpusEntry[] = [
    {
      file: 'ficha-ejemplo.png',
      variant: 'png',
      ficha: 'ficha-ejemplo',
      truth: {
        name: 'Dario Fuentes',
        code: '#PLMX',
        sex: 'male',
        age: 21,
        ethnicity: 'Caucásica',
        residence: 'Adams',
        activeByC: 0,
        bolos: 0,
        arrests: 6,
        photoLoaded: true,
      },
      photo: [PhotoLeft, PhotoTop, PhotoSide],
    },
  ];

  for (let i = 1; i <= Count; i++) {
    const { init, truth } = randomFicha();
    const ficha = String(i).padStart(2, '0');
    const add = (variant: Variant, file: string, at: Pick<CorpusEntry, 'area' | 'photo'>): void => {
      entries.push({ file, variant, ficha, truth, ...at });
    };

    const image = new FichaImage(init).toCanvas();
    write(`${ficha}-png.png`, image);
    add('png', `${ficha}-png.png`, placed(0, 0));
    write(`${ficha}-small.png`, scaled(image, 0.75));
    add('small', `${ficha}-small.png`, placed(0, 0, 0.75));
    write(`${ficha}-large.png`, new FichaImage({ ...init, scale: 1.5 }).toCanvas());
    add('large', `${ficha}-large.png`, placed(0, 0, 1.5));
    write(`${ficha}-jpeg.jpg`, image, 60);
    add('jpeg', `${ficha}-jpeg.jpg`, placed(0, 0));

    const screen = frame();
    const x = Math.floor(next() * (1920 - image.width));
    const y = Math.floor(next() * (1080 - image.height));
    screen.getContext('2d').drawImage(image, x, y);
    write(`${ficha}-frame.png`, screen);
    add('frame', `${ficha}-frame.png`, placed(x, y));

    entries.push(...hardVariants(ficha, init, truth));
  }

  writeFileSync(join(out, 'truth.json'), JSON.stringify({ seed: Seed, entries }, null, 2) + '\n');
  return entries;
}

/** Las capturas con las que fallaba el OCR, de la misma ficha. Tiran todas de more. */
function hardVariants(ficha: string, init: FichaImageInit, truth: Truth): CorpusEntry[] {
  const entries: CorpusEntry[] = [];
  const add = (variant: Variant, file: string, at: Partial<CorpusEntry> & Pick<CorpusEntry, 'photo'>): void => {
    entries.push({ file, variant, ficha, truth, ...at });
  };
  const image = new FichaImage(init).toCanvas();
  const alert = withIcons(init, truth);
  const withAlert = new FichaImage(alert.init).toCanvas();

  // Win+Mayús+S alrededor de la ventana, con el borde derecho a 8-78 px de los valores. Sin area:
  // el recorte puede comerse un trozo de la barra o de la franja del título.
  let screen = frame(more);
  let x = 100 + Math.floor(more() * 600);
  let y = 100 + Math.floor(more() * 450);
  screen.getContext('2d').drawImage(withAlert, x, y);
  const left = x + Math.round(more() * 40) - 20;
  const top = y + Math.round(more() * 40) - 20;
  const width = x + ValuesRight + 8 + Math.round(more() * 70) - left;
  const height = y + LastPanelBottom + Math.round(more() * 60) - top;
  const tight = createCanvas(width, height);
  tight.getContext('2d').drawImage(screen, left, top, width, height, 0, 0, width, height);
  write(`${ficha}-tight.png`, tight);
  add('tight', `${ficha}-tight.png`, { truth: alert.truth, photo: placed(x - left, y - top).photo });

  // La ventana cortada por el borde derecho de la pantalla, con 1090-1120 px a la vista.
  screen = frame(more);
  x = 1920 - 1090 - Math.floor(more() * 31);
  y = Math.floor(more() * (1080 - FichaHeight));
  screen.getContext('2d').drawImage(withAlert, x, y);
  write(`${ficha}-edge.png`, screen);
  add('edge', `${ficha}-edge.png`, { truth: alert.truth, ...placed(x, y), area: [x + BarLeft, y, 1920 - x - BarLeft, LastPanelBottom] });

  // La vista previa de Discord en vez de la imagen: la pantalla entera reducida a 960 x 540.
  screen = frame(more);
  x = Math.floor(more() * (1920 - image.width));
  y = Math.floor(more() * (1080 - image.height));
  screen.getContext('2d').drawImage(image, x, y);
  const half = scaled(screen, 0.5);
  write(`${ficha}-half.png`, half);
  add('half', `${ficha}-half.png`, placed(x / 2, y / 2, 0.5));
  write(`${ficha}-half.jpg`, half, 60);
  add('half-jpeg', `${ficha}-half.jpg`, placed(x / 2, y / 2, 0.5));

  // Un filtro del juego o una captura HDR sobre la ventana recortada.
  write(`${ficha}-gamma.png`, toned(image, (v) => 255 * (v / 255) ** 1.1));
  add('tonal', `${ficha}-gamma.png`, placed(0, 0));
  write(`${ficha}-contrast.png`, toned(image, (v) => 128 + 1.05 * (v - 128)));
  add('tonal', `${ficha}-contrast.png`, placed(0, 0));

  // El chat del juego, un recuadro oscuro y translúcido, sobre los primeros 150-400 px de la barra.
  // Acaba 6 px por debajo de ella: la foto, el nombre y la tabla se ven enteros.
  screen = frame(more);
  x = 250 + Math.floor(more() * (1920 - image.width - 250));
  y = 120 + Math.floor(more() * (1080 - image.height - 120));
  const context = screen.getContext('2d');
  context.drawImage(image, x, y);
  const covered = 150 + Math.floor(more() * 251);
  context.fillStyle = `rgba(0, 0, 0, ${(0.3 + more() * 0.4).toFixed(2)})`;
  context.fillRect(x - 200, y - 100, 200 + BarLeft + covered, 100 + BarTop + BarHeight + 6);
  write(`${ficha}-occluded.png`, screen);
  add('occluded', `${ficha}-occluded.png`, placed(x, y));

  return entries;
}

const entries = generate();
console.log(`${entries.length} imágenes en ${out}`);
