# Prueba de PaddleOCR

Compara PaddleOCR (PP-OCRv5 mobile: detector DB y reconocedor latino) con el camino de Tesseract
para decidir qué motor lleva la web. Todo se midió en Node el 17-12-2026; el navegador no se ha
medido todavía (ver "Límites").

## Conclusión

Recomiendo **PaddleOCR para toda la lectura**, con tres condiciones:

1. La comprobación del código no debe quitar el aviso de "tiene números" por la confianza que da
   Paddle. Con la regla actual (`trustedConfidence = 85` en `src/core/fichas/fichaReading.ts`),
   9 de sus 10 errores sin marcar son códigos con O leída como 0 o I leída como 1. Sin esa regla
   queda 1 error sin marcar en 459 campos.
2. Hace falta aislamiento entre orígenes (cabeceras COOP/COEP en `vercel.json`) para usar 4 hilos
   de wasm: unos 0,5 s por ficha. Con un hilo tarda unos 1,0-1,3 s, de 3 a 4 veces lo que tarda Tesseract.
3. La primera visita descarga 14,1 MB (brotli) en vez de 2,1 MB. Hay que importar
   `onnxruntime-web/wasm`: la entrada por defecto añade el wasm de WebGPU/JSEP, de 29,5 MB.

En los campos que no son el código, los dos motores empatan en el corpus: cada uno falla 1 de
408. La diferencia está en el código: Paddle acierta 36 de 51 y Tesseract 17. Paddle solo
confunde O/0 e I/1: su lectura lleva cifras y el aviso de "tiene números" la cubre, si no se quita
por la confianza. Tesseract también lee cifras como letras (4 como A, 8 como S, 1 como T). Entonces
la lectura se queda sin cifras y sin aviso: de ahí salen sus 5 errores sin marcar. Paddle también marca para revisar muchos menos campos bien leídos: 7 (28 sin la regla) frente a 166.

Paddle solo para algunos campos (por ejemplo, solo para releer el código con el reconocedor)
no compensa: ahorra el detector, pero sigue descargando unos 9,7 MB, mantiene dos motores y
el valor del código seguiría saliendo de Tesseract.

Si 14 MB o las cabeceras COOP/COEP no son aceptables, Tesseract sirve en todo menos en el código.
Ninguno de los dos pasa el listón que nos pusimos (≥ 99 % en 1x, 1,5x y pantalla completa; ≥ 97 %
en 0,75x y JPEG). Los dos se quedan cortos por el código.

## Modelos

Son de la organización oficial PaddlePaddle en Hugging Face y tienen licencia Apache-2.0 (está en
el README de cada repositorio). Se descargaron el 17-12-2026 en `bench/models/`, que git ignora.
El SHA-256 coincide con el oid LFS que publica Hugging Face. No se ha ejecutado nada de lo
descargado: ONNX Runtime carga el `.onnx` y el `inference.yml` se lee como texto.

| Archivo | Bytes | SHA-256 |
| --- | ---: | --- |
| `PP-OCRv5_mobile_det_onnx/inference.onnx` | 4 826 518 | `a431985659dc921974177a95adcfbb90fd9e51989a5e04d70d0b75f597b6e61d` |
| `PP-OCRv5_mobile_det_onnx/inference.yml` | 903 | `98069072e1b6b37d727fd9d9f11725faa46d6ea0de012f2ed26caea011c37699` |
| `PP-OCRv5_mobile_det_onnx/README.md` | 1 828 | `951c155673ac6c15feb85857c9024a62266e5956d15319ce578a8f508f399d66` |
| `latin_PP-OCRv5_mobile_rec_onnx/inference.onnx` | 8 042 023 | `7888113072263cb471b93f66dd5e2ad70548dc526fa1ace760d0d973dd121498` |
| `latin_PP-OCRv5_mobile_rec_onnx/inference.yml` | 6 817 | `0bbe984570f597af3638e50bdf2e8276f3ab26a61966096538b3b0d1849f5c84` |
| `latin_PP-OCRv5_mobile_rec_onnx/README.md` | 28 | `98b45ea81164d1e1a1dd82255207053b15cd6c69d922a1c5cf3387ce604d4b74` |

URL de cada archivo: `https://huggingface.co/PaddlePaddle/<repositorio>/resolve/main/<archivo>`, por
ejemplo `https://huggingface.co/PaddlePaddle/latin_PP-OCRv5_mobile_rec_onnx/resolve/main/inference.onnx`.
El código solo usa los dos `inference.onnx` y el `inference.yml` del reconocedor, que trae el
diccionario de 836 caracteres (ñ, vocales con tilde, º, °, #). Los demás archivos se guardaron
para saber de dónde salió cada modelo.

RapidOCR publica en ModelScope (`RapidAI/RapidOCR` v3.10.0) sus propias conversiones de estos
modelos v5 y unos PP-OCRv6 multilingües (tiny, small y medium). No se han probado.

## Cómo reproducirlo

```sh
for repo in PP-OCRv5_mobile_det_onnx latin_PP-OCRv5_mobile_rec_onnx; do
  mkdir -p bench/models/$repo
  for file in inference.onnx inference.yml README.md; do
    curl -fL -o bench/models/$repo/$file https://huggingface.co/PaddlePaddle/$repo/resolve/main/$file
  done
done
sha256sum bench/models/*/*                  # comparar con la tabla

npx vitest run src/ocr/paddle
npx tsx bench/corpus/generate.ts             # el corpus, si no está
npx tsx bench/paddle/run.ts [--engine node|wasm] [--threads N] [--runs N] [imagen]
npx tsx bench/paddle/compare.ts [--engine node|wasm] [--threads N] [--fichas N] [--skip-tesseract]
```

`run.ts` lee la ficha de ejemplo (o la imagen que se le pase). Saca las palabras con sus cajas,
la composición de la fila de BOLO, las relecturas de CaptureReader y los tiempos. `compare.ts`
pasa CaptureReader con los dos motores por la ficha de ejemplo y por las 10 primeras fichas del
corpus en sus cinco variantes. Cuenta los campos bien leídos, los errores sin marcar y los avisos
de más (campos bien leídos que se mandan a revisar).

## Qué hace `PaddleRecognizer`

Está en `src/ocr/paddle/` e implementa `TextRecognizer`. Recibe la sesión de ONNX Runtime y la
función de escalado, así que el mismo código vale con `onnxruntime-node` en el banco y con
`onnxruntime-web` en el navegador. Se aparta de PaddleOCR en esto:

- **Detección a la resolución de la captura**, como la tubería de PaddleOCR 3: amplía si el
  lado corto no llega a 64 px y reduce si el largo pasa de 4000 px. Ampliar la ficha a 1200 o
  1600 px de ancho no mejoró: en una tanda previa de 40 lecturas acertó 349 de 360 campos
  frente a 352, y la detección tardó más.
- **Cajas sin girar.** Las cajas del DB salen de las componentes conexas del mapa (umbral 0,3,
  puntuación ≥ 0,6, unclip 1,5 sobre el rectángulo). PaddleOCR usa rectángulos girados, y una
  captura no trae texto inclinado.
- **Una línea por ejecución del reconocedor, sin relleno a 320 px.** Con lotes de 8, un hilo
  tardaba casi un 40 % más. Sin rellenar cada línea a 320 px, el reconocedor tarda un 45 % menos
  y da la misma confianza o más.
- **Cajas ajustadas a la tinta.** La caja de cada palabra se recorta a las filas con tinta
  (`InkColumns.groupAround`). Así mide 10-11 px de alto, como las de Tesseract, que es lo que
  esperan las reglas de filas de CaptureReader.
- **Palabras = frases.** Paddle da líneas, no palabras. Cada línea se parte donde el hueco entre
  dos caracteres pasa de 1,2 alturas de línea, el mismo corte que PhraseGrouper. Por eso una
  palabra puede llevar espacios: "N° de arrestos", "Dario Fuentes".
- **`recognizeLine`** decodifica con CTC eligiendo solo entre los caracteres del alfabeto pedido
  (como la lista blanca de Tesseract). La confianza es la media de la probabilidad de cada
  carácter × 100, como pide el plan.
- **`recognizeComposite`** compone a escala 1 con su propio port de `OcrImage.Compose`
  (`images.ts`). `src/ocr/prepare.ts` está pensado para Tesseract: gris ampliado 3x y escalado
  asíncrono.
- Las líneas con probabilidad media < 0,5 se descartan: son la silueta de la foto o iconos.
- HighContrast convierte a texto oscuro sobre claro, como `Pixels.ToDarkTextOnLight`. Sin
  convertir acierta lo mismo (443/459) con un error más sin marcar (11), así que se queda.

## Resultados

Máquina: Ryzen 7 7800X3D (8 núcleos, 16 hilos), Windows 11, Node 24.19.0, onnxruntime-node y
onnxruntime-web 1.31.1, tesseract.js 7.0.0. Otros agentes usaban la máquina a la vez: la carga
de CPU antes de cada tanda iba del 15 % al 80 %. Los tiempos varían hasta un 30 % entre tandas.

### Ficha de ejemplo (1185 × 460)

Palabras de `recognize(HighContrast)`, todas bien (los ceros sueltos salen como "o", que
`OcrValues` convierte en 0):

```
"Mobile Data Computer"   x=9 y=7 w=158 h=15 conf=100.0
"Ficha Gubernamental"    x=478 y=64 w=201 h=15 conf=100.0
"Información personal"   x=426 y=157 w=203 h=19 conf=100.0
"Identificación"         x=439 y=183 w=84 h=11 conf=100.0
"#PLMX"                  x=1027 y=184 w=45 h=10 conf=100.0
"Télefono"               x=438 y=201 w=54 h=11 conf=100.0
"o"                      x=1064 y=202 w=7 h=10 conf=99.0
"Género"                 x=439 y=219 w=44 h=11 conf=100.0
"Masculino"              x=1008 y=219 w=63 h=11 conf=99.6
"Residencia"             x=439 y=237 w=67 h=11 conf=100.0
"Adams"                  x=1028 y=238 w=44 h=10 conf=100.0
"Edad"                   x=439 y=256 w=29 h=10 conf=100.0
"21"                     x=1059 y=256 w=12 h=10 conf=100.0
"Caucásica"              x=1007 y=273 w=64 h=11 conf=99.1
"Raza"                   x=439 y=274 w=29 h=10 conf=100.0
"ByC Activos"            x=439 y=355 w=75 h=14 conf=100.0
"o"                      x=1064 y=356 w=7 h=10 conf=99.0
"BOLO Relacionados"      x=439 y=373 w=122 h=11 conf=99.9
"o"                      x=1064 y=374 w=7 h=10 conf=98.9
"Dario Fuentes"          x=133 y=378 w=140 h=16 conf=100.0
"N° de arrestos"         x=439 y=392 w=89 h=10 conf=97.0
"6"                      x=1065 y=392 w=7 h=10 conf=99.9
"#PLMX"                  x=184 y=403 w=38 h=8 conf=99.8
```

Con `Original` salen las mismas 23 palabras, con "Nº" en vez de "N°".

- `CaptureReader.read`: `{"name":"Dario Fuentes","code":"#PLMX","sex":"male","age":21,
  "ethnicity":"Caucásica","residence":"Adams","activeByC":0,"bolos":0,"arrests":6,
  "photoLoaded":true}` y ninguna nota.
- `recognizeComposite` con la fila de BOLO del test de escritorio (204 × 44): "BOLO Relacionados 0".
- `recognizeLine`: "#PLMX" con 100,0 en la tabla y 99,9 bajo la foto. "6" con 99,9. Los ceros
  sueltos, releídos solo con cifras, dan "0" con confianza 0,6: el modelo está seguro de que es
  una "o". Entre 3 y 13 ms cada una con onnxruntime-node.

Tiempos de la ficha de ejemplo. Son medianas de 7 lecturas tras calentar, en dos tandas:

| Motor | `recognize` | detector + reconocedor | `CaptureReader.read` | primera lectura (abre sesiones) |
| --- | ---: | ---: | ---: | ---: |
| onnxruntime-node, 1 hilo | 369-376 ms | 100 + 234 ms | 422-437 ms | 658-686 ms |
| onnxruntime-node, 4 hilos | 183-188 ms | 40 + 113 ms | 231-235 ms | 497-511 ms |
| onnxruntime-web (wasm), 1 hilo | 1124-1169 ms | 290 + 800 ms | 1224-1252 ms | 1296-1324 ms |
| onnxruntime-web (wasm), 4 hilos | 366-429 ms | 90 + 270 ms | 468-474 ms | 802-906 ms |

### Corpus de fichas dibujadas

Se usaron 51 lecturas: la ficha de ejemplo y las fichas 01-10 de `bench/corpus/out` en cinco
variantes. Las variantes son `png` tal cual, `small` (0,75x, como la vista previa de Discord),
`large` (1,5x), `jpeg` (calidad 60) y `frame` (recortada de una pantalla de 1920 × 1080 con su
área conocida). Hay 9 campos por lectura. `photoLoaded` acertó siempre con los dos motores.

Paddle dio exactamente lo mismo en las ocho tandas, con onnxruntime-node y con wasm de 1 y 4
hilos. El camino de Tesseract lo estaba cambiando otra tarea mientras tanto (`fichaReading.ts`,
`tesseractRecognizer.ts` y `prepare.ts` entre las 01:29 y las 01:37). Sus cifras son las de la
tanda de las 01:43. En la de las 01:25, `small` daba 61/90; en la de las 01:37 hubo 9 errores sin marcar.

| Variante | Paddle: bien | sin marcar | avisos de más | Tesseract: bien | sin marcar | avisos de más |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| png (11) | 96/99 (97,0 %) | 2 | 1 | 92/99 (92,9 %) | 2 | 31 |
| small 0,75x (10) | 87/90 (96,7 %) | 2 | 4 | 82/90 (91,1 %) | 0 | 53 |
| large 1,5x (10) | 87/90 (96,7 %) | 1 | 0 | 83/90 (92,2 %) | 1 | 26 |
| jpeg q60 (10) | 86/90 (95,6 %) | 3 | 2 | 84/90 (93,3 %) | 0 | 29 |
| frame (10) | 87/90 (96,7 %) | 2 | 0 | 83/90 (92,2 %) | 2 | 27 |
| **total (51)** | **443/459 (96,5 %)** | **10** | **7** | **424/459 (92,4 %)** | **5** | **166** |

Por campo, Paddle falla 15 códigos (36/51) y un `activeByC` (50/51), y acierta todo lo demás.
Tesseract falla 34 códigos (17/51) y una edad (50/51, marcada), y acierta todo lo demás.

- Los fallos de Paddle son siempre tres códigos. "#O8B0" sale como "#08B0" y "#813O" como
  "#8130": O leída como 0. "#8I8P" sale como "#818P": I leída como 1. En la tipografía de la
  ficha la O es más ancha que el 0 y el 1 lleva remate, pero a 10 px de alto la diferencia es
  de uno o dos píxeles. Además, en `05-jpeg`, ByC sale "25" en vez de 15 con confianza de
  palabra 57,5. Con `Original` lo lee bien (99,9), pero CaptureReader solo repite con
  `Original` si falta algún campo.
- Tesseract falla en esos mismos tres códigos y también en "#Y4BC" ("#YABC"), "#IQJ4"
  ("#IQJA"), "#E81L" ("#ESIL") y "#Y1VB" ("#YTVB"). Sus 5 errores sin marcar son de este tipo:
  la lectura no tiene cifras y por tanto no lleva el aviso de "tiene números".
- Si Paddle nunca da por buena una relectura del código (simulado devolviendo confianza 0 en
  `recognizeLine`), quedan **1 error sin marcar y 28 avisos de más**. Usar el mínimo en vez de
  la media como confianza solo los baja de 10 a 8.

Medianas de `CaptureReader.read` por ficha (todas las variantes):

| Motor | mediana | por variante (png / small / large / jpeg / frame) |
| --- | ---: | --- |
| Paddle, onnxruntime-node, 1 hilo | 367 ms | 374 / 317 / 543 / 369 / 358 |
| Paddle, wasm, 1 hilo | 977-1273 ms | 1001 / 853 / 1357 / 977 / 962 (tanda rápida) |
| Paddle, wasm, 4 hilos | 479 ms | 473 / 425 / 668 / 483 / 473 |
| Tesseract (tesseract.js, wasm) | 233-381 ms | 273 / 545 / 283 / 276 / 269 (tanda de las 01:43) |

### Lo que descarga el navegador

| Archivo | Bytes | gzip -9 | brotli -11 |
| --- | ---: | ---: | ---: |
| detector `inference.onnx` | 4 826 518 | 4 530 401 | 4 438 579 |
| reconocedor `inference.onnx` | 8 042 023 | 7 317 099 | 7 226 108 |
| diccionario (`inference.yml` del reconocedor) | 6 817 | 2 234 | 1 240 |
| `ort-wasm-simd-threaded.wasm` | 14 848 852 | 3 827 372 | 2 449 236 |
| `ort.wasm.bundle.min.mjs` | 77 024 | 25 702 | 22 641 |
| **Paddle** | **27 801 234** | **15 702 808** | **14 137 804** |
| **Tesseract** (`worker.min.js`, `tesseract-core-simd-lstm.wasm.js`, `spa.traineddata`) | **6 305 212** | **2 613 656** | **2 120 792** |

Con `import 'onnxruntime-web'` en vez de `onnxruntime-web/wasm` se descarga
`ort-wasm-simd-threaded.jsep.wasm` (29,5 MB sin comprimir) en lugar del wasm de la tabla.

## Límites y pendientes

- Nada de esto se ha medido en un navegador. El wasm es el mismo que en Node, pero falta comprobar
  los 4 hilos dentro del Web Worker del OCR (crea workers anidados) con COOP/COEP en Chrome,
  Firefox y Safari. Sin aislamiento, onnxruntime-web pasa a un hilo y solo lo avisa en la consola.
- El corpus es sintético. La única captura real es la ficha de ejemplo.
- Es un procesador de sobremesa rápido. En un portátil normal puede tardar el doble o el triple (estimación, sin medir).
- Los modelos son float32. No se ha probado cuantizarlos a int8 ni los PP-OCRv6 tiny/small,
  que bajarían la descarga.
- Si se adopta Paddle, `images.ts` repite parte de `src/ocr/pixels.ts` (`toDarkTextOnLight`,
  componer): habría que juntarlos. Hay que servir los modelos desde `public/` e incluir la
  atribución de la licencia Apache-2.0.
