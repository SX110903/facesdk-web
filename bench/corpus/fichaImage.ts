import { join } from 'node:path';
import { GlobalFonts, createCanvas, type Canvas, type SKRSContext2D } from '@napi-rs/canvas';

const Background = 'rgb(18, 18, 18)';
const Panel = 'rgb(30, 30, 30)';
const Text = 'rgb(235, 235, 235)';
const Amber = 'rgb(255, 193, 7)';
const Red = 'rgb(231, 76, 60)';
const Alert = 'rgb(200, 40, 30)';

export const FichaWidth = 1185;
export const FichaHeight = 460;

/** Donde dibuja la barra amarilla y el fondo del último panel, para comprobar locateFicha. */
export const BarLeft = 6;
export const BarTop = 44;
export const BarWidth = FichaWidth - 42;
export const BarHeight = 54;
export const LastPanelBottom = 425;

/** Donde dibuja la foto, para comprobar el recorte que va al informe. */
export const PhotoLeft = 88;
export const PhotoTop = 130;
export const PhotoSide = 230;

/** Donde acaban los valores de la tabla, alineados a la derecha. */
export const ValuesRight = 1072;

// El MDC usa una sans geométrica muy parecida a Inter. La fuente va con el banco para que la
// ficha salga igual en cualquier equipo; con la que haya en el sistema el OCR cambia.
const fonts = join(import.meta.dirname, 'fonts');
GlobalFonts.registerFromPath(join(fonts, 'Inter-Regular.otf'), 'Tai Inter');
GlobalFonts.registerFromPath(join(fonts, 'Inter-SemiBold.otf'), 'Tai Inter SemiBold');
const Regular = '"Tai Inter"';
const SemiBold = '"Tai Inter SemiBold"';

export interface FichaImageInit {
  readonly name?: string;
  readonly code?: string;
  readonly gender?: string;
  readonly residence?: string;
  readonly age?: string;
  readonly ethnicity?: string;
  readonly activeByC?: string;
  readonly bolos?: string;
  readonly arrests?: string;
  readonly alertIcons?: boolean;
  readonly brokenPhoto?: boolean;
  readonly scale?: number;
}

/**
 * Dibuja una Ficha Gubernamental como la del MDC, con las medidas de docs/img/ficha-ejemplo.png
 * y datos inventados. scale la amplía o reduce entera, como una captura hecha con otro zoom.
 */
export class FichaImage {
  readonly name: string;
  readonly code: string;
  readonly gender: string;
  readonly residence: string;
  readonly age: string;
  readonly ethnicity: string;
  readonly activeByC: string;
  readonly bolos: string;
  readonly arrests: string;
  readonly alertIcons: boolean;
  readonly brokenPhoto: boolean;
  readonly scale: number;

  constructor(init: FichaImageInit = {}) {
    this.name = init.name ?? 'Iker Soto';
    this.code = init.code ?? '#KQRT';
    this.gender = init.gender ?? 'Masculino';
    this.residence = init.residence ?? 'Chamber';
    this.age = init.age ?? '23';
    this.ethnicity = init.ethnicity ?? 'Afroamericano';
    this.activeByC = init.activeByC ?? '1';
    this.bolos = init.bolos ?? '0';
    this.arrests = init.arrests ?? '2';
    this.alertIcons = init.alertIcons ?? false;
    this.brokenPhoto = init.brokenPhoto ?? false;
    this.scale = init.scale ?? 1;
  }

  toPng(): Buffer {
    return this.toCanvas().toBuffer('image/png');
  }

  toCanvas(): Canvas {
    const canvas = createCanvas(Math.trunc(FichaWidth * this.scale), Math.trunc(FichaHeight * this.scale));
    const context = canvas.getContext('2d');
    context.scale(this.scale, this.scale);
    context.fillStyle = Background;
    context.fillRect(0, 0, FichaWidth, FichaHeight);

    drawFrame(context);
    this.drawPhoto(context);
    this.drawTables(context);
    return canvas;
  }

  private drawPhoto(context: SKRSContext2D): void {
    const left = PhotoLeft;
    const top = PhotoTop;
    const side = PhotoSide;

    if (this.brokenPhoto) {
      write(context, 'Editar ficha', left + side / 2, top + side / 2, `12px ${Regular}`, Text, 'center');
    } else {
      context.fillStyle = 'rgb(120, 124, 132)';
      context.fillRect(left, top, side, side);
      context.fillStyle = 'rgb(70, 72, 78)';
      ellipse(context, left + 115, top + 80, 35, 40);
      context.beginPath();
      context.roundRect(left + 45, top + 130, 140, 100, 50);
      context.fill();
      context.fillStyle = Background;
      context.fillRect(left, top + side, side, 45);
    }

    write(context, this.name, left + side / 2, 394, `22px ${Regular}`, Amber, 'center');
    write(context, this.code, left + side / 2, 411, `11px ${SemiBold}`, Text, 'center');
  }

  private drawTables(context: SKRSContext2D): void {
    drawPanel(context, 120, 318, Amber);
    write(context, 'Información personal', 425, 172, `20px ${SemiBold}`, Amber);
    const personal = [
      ['Identificación', this.code],
      ['Télefono', '0'],
      ['Género', this.gender],
      ['Residencia', this.residence],
      ['Edad', this.age],
      ['Raza', this.ethnicity],
    ] as const;
    personal.forEach(([label, value], i) => drawRow(context, 181 + i * 18, label, value, false));

    drawPanel(context, 332, 425, Red);
    const record = [
      ['ByC Activos', this.activeByC],
      ['BOLO Relacionados', this.bolos],
      ['Nº de arrestos', this.arrests],
    ] as const;
    record.forEach(([label, value], i) => drawRow(context, 353 + i * 18, label, value, this.alertIcons && i < 2));
  }
}

function drawFrame(context: SKRSContext2D): void {
  context.fillStyle = 'rgb(32, 32, 32)';
  context.fillRect(0, 0, FichaWidth, 26);
  write(context, 'Mobile Data Computer', 8, 19, `15px ${Regular}`, Text);

  context.fillStyle = Amber;
  context.fillRect(BarLeft, BarTop, BarWidth, BarHeight);
  context.fillStyle = 'rgb(70, 90, 140)';
  ellipse(context, 35, 71, 23, 23);
  write(context, 'Ficha Gubernamental', (FichaWidth - 30) / 2, 78, `20px ${Regular}`, 'rgb(40, 40, 40)', 'center');

  context.fillStyle = 'rgb(40, 40, 40)';
  context.fillRect(FichaWidth - 18, 30, 8, FichaHeight - 30);
}

function drawPanel(context: SKRSContext2D, top: number, bottom: number, stripe: string): void {
  context.fillStyle = stripe;
  context.fillRect(393, top, 724, 5);
  context.fillStyle = Panel;
  context.fillRect(393, top + 5, 724, bottom - top - 5);
}

function drawRow(context: SKRSContext2D, y: number, label: string, value: string, withIcon: boolean): void {
  const labelX = 438;
  const font = `13px ${SemiBold}`;

  // El texto se coloca por su línea base; 13 px de letra tienen la base unos 12 por debajo.
  write(context, label, labelX, y + 12, font, Text);
  write(context, value, ValuesRight, y + 12, font, Text, 'right');

  if (withIcon) {
    // El triángulo rojo de alerta que el MDC pone delante de los ByC y BOLO.
    context.font = font;
    const x = ValuesRight - context.measureText(value).width - 11;
    context.strokeStyle = Alert;
    context.lineWidth = 1.2;
    context.beginPath();
    context.moveTo(x - 6, y + 2);
    context.lineTo(x, y + 13);
    context.lineTo(x - 12, y + 13);
    context.closePath();
    context.moveTo(x - 6, y + 6);
    context.lineTo(x - 6, y + 9);
    context.stroke();
  }
}

function ellipse(context: SKRSContext2D, x: number, y: number, radiusX: number, radiusY: number): void {
  context.beginPath();
  context.ellipse(x, y, radiusX, radiusY, 0, 0, 2 * Math.PI);
  context.fill();
}

function write(
  context: SKRSContext2D,
  text: string,
  x: number,
  baseline: number,
  font: string,
  color: string,
  align: CanvasTextAlign = 'left',
): void {
  context.font = font;
  context.fillStyle = color;
  context.textAlign = align;
  context.fillText(text, x, baseline);
}
