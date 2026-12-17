# Corpus del banco de pruebas del OCR

Fichas Gubernamentales dibujadas con datos conocidos, para medir cuánto y qué tan rápido lee el OCR
sin depender de capturas reales (que llevan datos de jugadores y no se suben al repositorio).

```sh
npx tsx bench/corpus/generate.ts             # escribe bench/corpus/out/ (no se sube)
TAI_BENCH=1 npx vitest run bench/smoke.test.ts
```

El segundo comando lee `ficha-ejemplo.png` y, si existe `out/truth.json`, todo el corpus, por el
mismo camino que la página (`readFicha`: localizar la ficha, recortarla y leerla). Deja en
`out/informe.txt`, por variante, cuántas fichas y campos salen bien, cuántos salen mal sin aviso y
cuántos avisos sobran; después, qué avisos sobran y cada campo mal leído (`SIN AVISO` delante si
la app no lo habría marcado). Falla si la ficha no sale donde está o si el recorte de la foto
para el informe no es la foto.

## Qué hay

- `fichaImage.ts`: dibuja la ficha con las medidas de `ficha-ejemplo.png` (1185 x 460). Es el
  `FichaImage` de los tests de escritorio pasado a `@napi-rs/canvas`. El texto sale igual en
  Windows, Linux y macOS, así que los resultados se pueden comparar entre equipos.
- `ficha-ejemplo.png`: una captura real con datos de prueba (Dario Fuentes, #PLMX, 21 años,
  Caucásica, Adams, 0 ByC, 0 BOLO, 6 arrestos). Es la misma de `docs/img` en escritorio.
- `fonts/`: Inter, la sans más parecida a la del MDC, con su licencia (SIL OFL 1.1).
- `generate.ts`: 40 fichas con semilla fija (siempre las mismas), cada una en once variantes:
  480 imágenes, más `ficha-ejemplo.png`.

## Variantes

| Archivo          | Qué es                                                                 |
| ---------------- | ---------------------------------------------------------------------- |
| `NN-png.png`     | La ficha tal cual, 1185 x 460.                                         |
| `NN-small.png`   | Reducida al 75 % después de dibujarla, como en una pantalla pequeña.    |
| `NN-large.png`   | Dibujada con zoom de 1,5 (pantalla con escalado).                       |
| `NN-jpeg.jpg`    | La de 1185 x 460 en JPEG de calidad 60.                                 |
| `NN-frame.png`   | Pegada en una pantalla de 1920 x 1080 con la ciudad de noche detrás.    |
| `NN-tight.png`   | Recortada a mano, con el borde derecho a 8-78 px de los valores.        |
| `NN-edge.png`    | La ventana cortada por el borde derecho de la pantalla.                 |
| `NN-half.png`    | La pantalla entera reducida a 960 x 540, como la vista previa de Discord. |
| `NN-half.jpg`    | La misma en JPEG de calidad 60 (variante `half-jpeg`).                  |
| `NN-gamma.png`   | Con un filtro del juego: gamma 1,1 (variante `tonal`).                  |
| `NN-contrast.png`| Con un filtro del juego: contraste 1,05 (variante `tonal`).             |
| `NN-occluded.png`| En pantalla, con un recuadro translúcido como el del chat sobre la barra. |

De `tight` en adelante son capturas con las que el OCR fallaba. Salen de otra semilla, así que los
archivos de las cinco primeras siguen siendo los mismos, byte a byte. En `tight` y `edge` los ByC y BOLO llevan
siempre los dos iconos rojos de alerta.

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
      "area": [31, 446, 1143, 425],
      "photo": [113, 576, 230]
    }
  ]
}
```

`truth` usa los nombres de `Ficha` (`new Ficha(entry.truth)` vale tal cual). `area` está en todas
menos en `tight`: dónde está la ficha en la imagen, de la franja del título al final del último
panel, `[x, y, ancho, alto]`, que es lo que tiene que devolver `locateFicha` (con 4 px de margen).
`photo` es dónde está la foto, `[x, y, lado]`.

## Capturas reales

```sh
TAI_CAPTURAS=<carpeta> npx vitest run bench/realCaptures.test.ts
```

Lee cada PNG o JPG de la carpeta por el mismo camino que la página y saca una tabla con el tiempo,
los campos bien, los marcados y los que salen mal sin aviso. Junto a cada captura puede ir un JSON
con los campos esperados, el de los tests de escritorio (`name`, `code`, `sex`, `age`, `ethnicity`,
`residence`, `byc`, `bolos`, `arrests`). Falla si algún campo sale mal sin aviso.

## Resultado actual

Node 24 con ONNX Runtime nativo y los modelos de `public/paddle` (lee lo mismo que el wasm del
navegador, que tarda más: unos 330 ms por ficha en Chrome con cuatro hilos):

| Variante  | Fichas enteras | Campos bien | Mal sin aviso | Marcados (de más) | Mediana |
| --------- | -------------- | ----------- | ------------- | ----------------- | ------- |
| png       | 41/41          | 369/369     | 0             | 5 (5)             | 174 ms  |
| small     | 40/40          | 360/360     | 0             | 360 (360)         | 153 ms  |
| large     | 40/40          | 360/360     | 0             | 0 (0)             | 259 ms  |
| jpeg      | 40/40          | 360/360     | 0             | 6 (6)             | 176 ms  |
| frame     | 40/40          | 360/360     | 0             | 5 (5)             | 176 ms  |
| tight     | 40/40          | 360/360     | 0             | 0 (0)             | 178 ms  |
| edge      | 40/40          | 360/360     | 0             | 2 (2)             | 180 ms  |
| half      | 25/40          | 343/360     | 0             | 360 (343)         | 143 ms  |
| half-jpeg | 21/40          | 334/360     | 0             | 360 (334)         | 146 ms  |
| tonal     | 80/80          | 720/720     | 0             | 5 (5)             | 173 ms  |
| occluded  | 40/40          | 360/360     | 0             | 6 (6)             | 171 ms  |

En `small`, `half` y `half-jpeg` la barra mide el 75 % o menos de lo que mide a 1920 x 1080 y la
página marca todos los campos; los que no tienen otra nota dicen «La ficha sale pequeña:
compruébalo o, si es una vista previa, pega la imagen original.». A ese tamaño se pierden letras
(`Litle Seoul`, `#OXRB` por `#GXRB`) sin que baje la confianza del OCR. `small` sale bien en el
banco, pero en 200 recortes a mano salían mal y sin aviso 3 campos a x0,85, 6 a x0,8, 9 a x0,75 y
15 a x0,71 (una pantalla de 1366 x 768); a x0,9 y a x1, uno o ninguno. Marcar desde x0,85 cogería
también esos fallos, pero dejaría en ámbar todas las lecturas de una pantalla de 1536 x 864 o de
1600 x 900. Por arriba, una ficha de más de x1,6 (4K con la interfaz a x2 o x3) se reduce antes de
leerla: leída tal cual, el detector tardaba el doble o el triple y no acertaba más.
`half-jpeg` tenía 6 fichas sin foto leídas como si la tuvieran: el «Editar ficha» salía como
«Edtar ficha» o «Edltar ficna».

Cuando algo tapa un extremo de la barra (el chat, una notificación, el borde de la pantalla),
`locateFicha` alarga el recorte por ese lado hasta lo que mide la barra entera. Para saber qué lado
es, mira primero junto a cada extremo: el margen de la ventana tiene el brillo de su fondo, y un
recuadro negro o gris no. Un recuadro casi del color del fondo no se distingue así, y entonces mira
debajo de la barra, donde por el lado tapado sigue el fondo de la ventana. Solo alarga ese lado si
junto al otro también se ve el margen debajo de la barra; si no, alarga los dos y la página marca
todos los campos con «Algo tapa un extremo de la ficha: compruébalo o vuelve a capturarla sin nada
encima.».

Mirar solo debajo de la barra no basta: si el recuadro baja también hasta allí y al otro lado hay un
juego oscuro, el fondo no sigue por el lado tapado y el juego lo parece por el otro. Antes de mirar
el margen se alargaba entonces el lado que no era, sin avisar, y el recorte dejaba fuera la foto o
los valores. Dónde recorta ahora, medido sin OCR:

- 730 capturas con un recuadro del juego sobre la barra (PNG, JPEG de calidad 60 y 85, y a x0,8 y
  x1,5): acierta el lado en 717 y avisa en 5; en 6 la barra se ve entera y en 2 no la encuentra.
- 180 con un recuadro negro o gris que baja por debajo de la barra y un juego oscuro al otro lado,
  en los mismos formatos: acierta en las 180. Antes alargaba el lado que no era en 178.
- 1080 con recuadros de seis colores, de tres altos y sobre cinco fondos de juego (PNG y JPEG de
  calidad 70, a x0,8, x1 y x1,25): acierta en 740 y avisa en 340, todas con un recuadro a 8 niveles
  o menos del brillo del fondo y casi todas con un juego oscuro al otro lado, que deja los dos
  extremos iguales. Antes se equivocaba de lado sin avisar en 154. Leídas con el OCR, lo que sale
  mal sin aviso es casi todo lo que el recuadro tapa: valores cortados o a medio ver (62 campos,
  como «Sa» por «Sandy Shores») y la foto (40); fuera del recuadro, 2 (una ñ y un 0 leído como 8).
- 3000 al azar más difíciles (recuadros grises o teñidos, en PNG y en JPEG de calidad 50 a 90, de
  x0,75 a x1,5): 3 se recortan por el lado que no es sin aviso, las tres con un recuadro teñido con
  el brillo del fondo, en JPEG. Antes, 515.

Antes este texto decía que dos números salían mal sin aviso porque el OCR confundía cifras (un 7
leído como 4 y un 9 como 3). No era eso: los dos iconos rojos de alerta salían como un solo
recuadro alto que tocaba las filas de ByC y BOLO, y una fila se quedaba con el número de la otra
(el 4 era de los BOLO y el 3 de los ByC). Ahora cada fila se junta solo con lo que está a su altura.
