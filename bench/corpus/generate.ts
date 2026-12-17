// Genera el corpus del banco de pruebas del OCR: fichas dibujadas con datos conocidos, en las formas
// en que llegan las capturas. Uso: npx tsx bench/corpus/generate.ts
import { copyFileSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createCanvas, type Canvas } from '@napi-rs/canvas';
import { BarLeft, BarWidth, FichaImage, LastPanelBottom, type FichaImageInit } from './fichaImage';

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

export interface CorpusEntry {
  readonly file: string;
  /** png: tal cual; small: reducida al 75 %, como la vista previa de Discord; large: con zoom de 1,5; jpeg: calidad 60; frame: dentro de una pantalla de 1920 x 1080. */
  readonly variant: 'png' | 'small' | 'large' | 'jpeg' | 'frame';
  readonly ficha: string;
  readonly truth: Truth;
  /** Solo en frame: dónde está la ficha (de la franja del título al final del último panel), [x, y, ancho, alto]. */
  readonly area?: readonly [number, number, number, number];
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
function frame(): Canvas {
  const canvas = createCanvas(1920, 1080);
  const context = canvas.getContext('2d');
  const sky = context.createLinearGradient(0, 0, 0, 1080);
  sky.addColorStop(0, `rgb(${20 + next() * 30}, ${25 + next() * 30}, ${50 + next() * 40})`);
  sky.addColorStop(1, `rgb(${60 + next() * 60}, ${40 + next() * 40}, ${30 + next() * 40})`);
  context.fillStyle = sky;
  context.fillRect(0, 0, 1920, 1080);

  for (let i = 0; i < 40; i++) {
    const width = 60 + next() * 200;
    const height = 200 + next() * 700;
    const x = next() * 1920;
    const shade = 15 + next() * 40;
    context.fillStyle = `rgb(${shade}, ${shade}, ${shade + 10})`;
    context.fillRect(x, 1080 - height, width, height);
    for (let w = 0; w < 25; w++) {
      context.fillStyle = chance(0.5) ? 'rgb(230, 200, 120)' : 'rgb(150, 180, 220)';
      context.fillRect(x + next() * (width - 8), 1080 - height + next() * height, 6, 9);
    }
  }

  context.fillStyle = 'rgba(10, 10, 10, 0.8)';
  context.beginPath();
  context.arc(150, 930, 110, 0, 2 * Math.PI);
  context.fill();
  return canvas;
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
    },
  ];

  for (let i = 1; i <= Count; i++) {
    const { init, truth } = randomFicha();
    const ficha = String(i).padStart(2, '0');
    const add = (variant: CorpusEntry['variant'], file: string, area?: CorpusEntry['area']): void => {
      entries.push(area === undefined ? { file, variant, ficha, truth } : { file, variant, ficha, truth, area });
    };

    const image = new FichaImage(init).toCanvas();
    write(`${ficha}-png.png`, image);
    add('png', `${ficha}-png.png`);
    write(`${ficha}-small.png`, scaled(image, 0.75));
    add('small', `${ficha}-small.png`);
    write(`${ficha}-large.png`, new FichaImage({ ...init, scale: 1.5 }).toCanvas());
    add('large', `${ficha}-large.png`);
    write(`${ficha}-jpeg.jpg`, image, 60);
    add('jpeg', `${ficha}-jpeg.jpg`);

    const screen = frame();
    const x = Math.floor(next() * (1920 - image.width));
    const y = Math.floor(next() * (1080 - image.height));
    screen.getContext('2d').drawImage(image, x, y);
    write(`${ficha}-frame.png`, screen);
    add('frame', `${ficha}-frame.png`, [x + BarLeft, y, BarWidth, LastPanelBottom]);
  }

  writeFileSync(join(out, 'truth.json'), JSON.stringify({ seed: Seed, entries }, null, 2) + '\n');
  return entries;
}

const entries = generate();
console.log(`${entries.length} imágenes en ${out}`);
