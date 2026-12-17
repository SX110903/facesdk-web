import type { CaptureReader } from '../core/fichas/captureReader';
import { FichaFields } from '../core/fichas/ficha';
import type { FichaReading } from '../core/fichas/fichaReading';
import type { RgbaImage } from '../core/ocr/rgbaImage';
import type { CaptureRead } from './engine';
import { type FichaLocation, locateFicha } from './locateFicha';
import { cropImage, shrinkImage } from './raster';

// Ancho de la barra amarilla en una captura a 1920 x 1080 sin escalar la interfaz.
const NativeBarWidth = 1143;

// Una ficha mucho más grande (4K con la interfaz a x2 o x3) se reduce antes de leerla: el detector
// tarda más y no acierta más. Hasta x1,6 se lee tal cual, que da los mismos avisos que siempre. En
// una más pequeña salen letras y cifras cambiadas sin que baje la confianza del OCR, así que por
// debajo de x0,75 se marca todo. Con el límite más alto quedarían en ámbar todas las lecturas de una
// pantalla de 1536 x 864 o de 1600 x 900. Lo medido está en bench/corpus/README.md.
const MaxBarWidth = 1.6 * NativeBarWidth;
const MinBarWidth = 0.75 * NativeBarWidth;

// Sirve para las dos: la vista previa de Discord y una pantalla pequeña, que no tiene arreglo.
export const smallCapture = 'La ficha sale pequeña: compruébalo o, si es una vista previa, pega la imagen original.';

// Cuando locateFicha no sabe cuánto falta de la barra por cada lado y alarga el recorte por los dos.
export const coveredEnd = 'Algo tapa un extremo de la ficha: compruébalo o vuelve a capturarla sin nada encima.';

// Si el recorte da menos campos, ha salido mal (un filtro del juego que engañe a locateFicha, por
// ejemplo) y se lee también la captura entera.
const MinFieldsInArea = 3;

/**
 * Lo que hace el worker con cada captura: busca la ficha, la recorta y la lee. Va aparte para que
 * el banco de pruebas mida lo mismo que llega a la página. Sin la barra amarilla se lee entera.
 */
export async function readFicha(image: RgbaImage, reader: CaptureReader, signal?: AbortSignal): Promise<CaptureRead> {
  const location = locateFicha(image);
  if (location === null) {
    return { area: null, reading: await reader.read(image, signal) };
  }

  let read: CaptureRead = { area: location.area, reading: await readArea(image, location, reader, signal) };
  if (fieldsOf(read.reading) < MinFieldsInArea) {
    const whole = await reader.read(image, signal);
    if (fieldsOf(whole) > fieldsOf(read.reading)) {
      read = { area: null, reading: whole };
    }
  }

  let { reading } = read;
  if (location.barWidth < MinBarWidth) {
    reading = reading.withNoteOnEveryField(smallCapture);
  }

  if (location.unknownEnd) {
    reading = reading.withNoteOnEveryField(coveredEnd);
  }

  return { ...read, reading };
}

/** Lee la ficha recortada, sin lo que hay encima del final de la barra. Los recuadros, en píxeles del recorte. */
async function readArea(
  image: RgbaImage,
  { area, barBottom, barWidth }: FichaLocation,
  reader: CaptureReader,
  signal?: AbortSignal,
): Promise<FichaReading> {
  const crop = cropImage(image, area);
  const headerBottom = barBottom - area.y;
  if (barWidth <= MaxBarWidth) {
    return reader.read(crop, signal, headerBottom);
  }

  const scale = NativeBarWidth / barWidth;
  const small = shrinkImage(crop, Math.round(crop.width * scale), Math.round(crop.height * scale));
  return (await reader.read(small, signal, headerBottom * scale)).scaled(1 / scale);
}

function fieldsOf(reading: FichaReading): number {
  return FichaFields.all.length - reading.missingFields.length;
}
