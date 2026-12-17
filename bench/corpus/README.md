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
`locateFicha` alarga el recorte por ese lado hasta lo que mide la barra entera. El lado lo dice el
logo redondo y azul del extremo izquierdo: si se ve, lo tapado es el derecho. Si no, el izquierdo está
tapado o fuera de la imagen, y el derecho también si junto a él no se ve el margen de la ventana:
un recuadro negro o gris lo oscurece o lo aclara, y uno negro translúcido o marrón, que deja la
barra tan apagada como el fondo, la deja más roja que azul. Con los dos extremos tapados no se sabe
cuánto falta por cada lado: alarga los dos y la página marca todos los campos con «Algo tapa un
extremo de la ficha: compruébalo o vuelve a capturarla sin nada encima.». También avisa si la
captura empieza en la barra, sin el logo, y aun así falta un trozo: entonces alarga por la derecha,
pero un recuadro del color del fondo sobre ese extremo no se distingue del margen.

Antes no se miraba el logo, sino el margen junto a cada extremo y, si eso no decidía, el fondo bajo
la barra. Así se equivocaba de lado sin avisar cuando el borde de la imagen cortaba un extremo y un
recuadro negro al 90 % o marrón tapaba el otro (el borde contaba como tapado, y la barra bajo el
recuadro queda tan apagada como el fondo, así que ese extremo parecía libre), con un cartel amarillo
del juego pegado a la ventana (la barra se lo come y el margen cae en el juego) y con el chat más
abajo que una tarjeta sobre la barra. Medido sin OCR sobre 22 452 capturas: recuadros de veinte
colores oscuros, opacos y translúcidos, de tres anchos y tres hondos, sobre uno u otro extremo, con
siete fondos de juego, en PNG y en JPEG de calidad 70, a x0,8, x1 y x1,25; también con el borde de
la imagen junto al otro extremo, con un segundo recuadro más hondo, con un cartel amarillo junto a
la ventana o con el chat translúcido:

|       | Bien   | Avisa | Corta sin avisar | Más ancho | Sin barra |
| ----- | ------ | ----- | ---------------- | --------- | --------- |
| Antes | 10 029 | 8 272 | 3 996            | 141       | 14        |
| Ahora | 21 327 | 216   | 8                | 887       | 14        |

Las 216 que avisan empiezan a mitad del logo y tienen un recuadro casi del color del fondo sobre el
otro extremo. Las 8 que se cortan son JPEG a x0,8: en 7 hay un cartel amarillo y el alto de la barra
sale corto, y en la otra un chat negro al 30 % deja ver casi toda la barra y no se alarga. Más ancho
es más de 20 px de juego a un lado: el cartel amarillo (459) y el borde de la imagen 40 px dentro de
la barra con un recuadro en el otro extremo (428), donde lo que corta el borde se añade también por
el lado tapado. El logo se ve en todas las capturas que lo dejan a la vista y en ninguna de las que
lo tapan, salvo bajo el chat al 30 %, que lo deja ver.

Al principio el logo era cualquier cosa sin amarillo de medio alto junto al comienzo de la barra, y
un icono del juego (la voz, el estado) pegado al recuadro que tapa el logo pasaba por él: el recorte
perdía la foto y el nombre, se alargaba por la derecha hasta el juego y no avisaba. Con iconos
blancos, grises y rojos de 36 px junto a un recuadro negro, gris o translúcido, 546 campos salían mal
sin aviso en 108 capturas. Ahora ese tramo ha de ser azul en su mayor parte y salen 0. Las fichas sin
tapar, de x0,76 a x1,5 y de PNG a JPEG de calidad 50, se reconocen igual que antes, y con filtros
fríos o desaturados el logo sigue siendo azul.

Con un filtro cálido fuerte sobre toda la captura (el azul al 72 % o menos, el balance de blancos un
20 % hacia el rojo, sepia al 35 %), la barra sigue amarilla pero el logo deja de ser azul. Si a la
izquierda de ese tramo se ve el margen de la ventana y el extremo derecho no se ve tapado, puede ser
el logo bajo el filtro con un recuadro del color del fondo sobre el derecho, o un icono pegado a un
recuadro así sobre el logo: no se sabe qué lado falta, así que se alarga por los dos y se avisa. Antes
se tomaba por un icono y se cortaban los valores sin avisar. Leídas con el OCR, en 48 capturas por
filtro con un recuadro sobre el extremo derecho, los campos mal sin aviso eran 41 con el azul al
70 %, 31 a 3400 K, 21 con el balance un 20 % cálido y 35 con sepia al 40 %; ahora son 0, 0, 0 y 2,
los mismos que sin mirar el color. A cambio, con esos filtros avisan de 46 a 48 de las 48, y un icono
blanco, gris o rojo pegado a un recuadro del color del fondo, que antes salía bien, ahora avisa. Un
icono azul o gris azulado de más de medio alto junto al recuadro que tapa el logo sigue pasando por
él.

Leídas con el OCR, en una muestra de 1843 de esas capturas que da más peso a las difíciles, con una
de cada diez de las de JPEG: campos mal sin aviso, de 314 a 18, y fotos, de 68 a 1; campos marcados,
de 6127 a 1097. En las 19 capturas que siguen con algo mal sin aviso, la foto y los valores caen
dentro del recorte, en 14 a 2 px o menos de los extremos de la barra, pero el recuadro tapa parte de
la ficha y el OCR lee otra cosa: de 17 leídas otra vez sin el recuadro, 12 salen bien, 3 con aviso y
2 siguen mal sin aviso. En la muestra de JPEG (756) antes no había ninguna, porque casi la mitad
llevaba el aviso en todos los campos, y ahora hay 7.

Un recuadro que baja sobre la columna de valores deja leer solo el principio de alguno («Grea» por
«Great Chaparral», «Tat» por «Tataviam Mountains») y el OCR lo da con buena confianza. Los valores
van alineados a la derecha, así que el lector marca la residencia, la raza o el número que acaba más
de media letra antes que los demás. En 960 capturas con un recuadro de ocho colores sobre uno u otro
extremo, a x0,8, x1 y x1,25, en PNG y JPEG de calidad 70, los campos mal sin aviso bajan de 24 a 5,
con 19 campos marcados más. Con un recuadro en cada extremo bajan de 527 a 437, y con el borde de la
pantalla cortando la ficha, de 185 a 156. En el banco no marca ningún campo de más. Uno de los 5 que
quedan es un 1 leído como 5 con el recorte justo: antes salía marcado solo porque la captura llevaba
el aviso en todos los campos.

Antes este texto decía que dos números salían mal sin aviso porque el OCR confundía cifras (un 7
leído como 4 y un 9 como 3). No era eso: los dos iconos rojos de alerta salían como un solo
recuadro alto que tocaba las filas de ByC y BOLO, y una fila se quedaba con el número de la otra
(el 4 era de los BOLO y el 3 de los ByC). Ahora cada fila se junta solo con lo que está a su altura.
