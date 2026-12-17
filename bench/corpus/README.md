# Corpus del banco de pruebas del OCR

Fichas Gubernamentales dibujadas con datos conocidos, para medir cuánto y qué tan rápido lee el OCR
sin depender de capturas reales (que llevan datos de jugadores y no se suben al repositorio).

```sh
npx tsx bench/corpus/generate.ts             # escribe bench/corpus/out/ (no se sube)
TAI_BENCH=1 npx vitest run bench/smoke.test.ts
```

El segundo comando lee `ficha-ejemplo.png` y, si existe `out/truth.json`, todo el corpus. Deja en
`out/informe.txt`, por variante, cuántas fichas y campos salen bien, cuántos salen mal sin aviso y
cuántos avisos sobran; después, qué avisos sobran y cada campo mal leído (`SIN AVISO` delante si
la app no lo habría marcado).

## Qué hay

- `fichaImage.ts`: dibuja la ficha con las medidas de `ficha-ejemplo.png` (1185 x 460). Es el
  `FichaImage` de los tests de escritorio pasado a `@napi-rs/canvas`. El texto sale igual en
  Windows, Linux y macOS, así que los resultados se pueden comparar entre equipos.
- `ficha-ejemplo.png`: una captura real con datos de prueba (Dario Fuentes, #PLMX, 21 años,
  Caucásica, Adams, 0 ByC, 0 BOLO, 6 arrestos). Es la misma de `docs/img` en escritorio.
- `fonts/`: Inter, la sans más parecida a la del MDC, con su licencia (SIL OFL 1.1).
- `generate.ts`: 40 fichas con semilla fija (siempre las mismas), cada una en cinco variantes.

## Variantes

| Archivo          | Qué es                                                                 |
| ---------------- | ---------------------------------------------------------------------- |
| `NN-png.png`     | La ficha tal cual, 1185 x 460.                                         |
| `NN-small.png`   | Reducida al 75 % después de dibujarla, como la vista previa de Discord. |
| `NN-large.png`   | Dibujada con zoom de 1,5 (pantalla con escalado).                       |
| `NN-jpeg.jpg`    | La de 1185 x 460 en JPEG de calidad 60.                                 |
| `NN-frame.png`   | Pegada en una pantalla de 1920 x 1080 con la ciudad de noche detrás.    |

Los datos se eligen para que cueste leerlos: códigos de cuatro letras, como en el juego, cargados
de las que el OCR confunde (O, Q, D, I, B, S, Z, G); números de una cifra y muchos ceros; residencias largas; hombres y mujeres; un cuarto sin foto («Editar ficha»);
y el icono rojo de alerta delante de los ByC y BOLO en la mayoría de las que los tienen.

## truth.json

```json
{
  "seed": 20261217,
  "entries": [
    {
      "file": "07-frame.png",
      "variant": "frame",
      "ficha": "07",
      "truth": { "name": "Oscar Ferrer", "code": "#GBVQ", "sex": "male", "age": 70, "ethnicity": "Árabe",
                 "residence": "Mirror Park", "activeByC": 0, "bolos": 0, "arrests": 1, "photoLoaded": false },
      "area": [31, 446, 1143, 425]
    }
  ]
}
```

`truth` usa los nombres de `Ficha` (`new Ficha(entry.truth)` vale tal cual). `area` solo está en
las variantes `frame`: dónde está la ficha en la pantalla, de la franja del título al final del
último panel, `[x, y, ancho, alto]`, que es lo que tiene que devolver `locateFicha`.

## Resultado actual

Node 24 con ONNX Runtime nativo y los modelos de `public/paddle` (lee lo mismo que el wasm del
navegador, que tarda más: unos 330 ms por ficha en Chrome con cuatro hilos):

| Variante | Fichas enteras | Campos bien | Mal sin aviso | Avisos de más | Mediana |
| -------- | -------------- | ----------- | ------------- | ------------- | ------- |
| png      | 39/41          | 367/369     | 1             | 7             | 180 ms  |
| small    | 39/40          | 359/360     | 0             | 3             | 160 ms  |
| large    | 40/40          | 360/360     | 0             | 5             | 271 ms  |
| jpeg     | 36/40          | 356/360     | 1             | 8             | 182 ms  |
| frame    | 40/40          | 360/360     | 0             | 5             | 179 ms  |

Lo que queda mal son números de las filas de ByC y BOLO, junto al icono rojo de alerta: casi
todos salen marcados; dos (un 7 leído como 4 y un 9 como 3) salen con confianza y sin aviso.
