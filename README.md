# Tai web

Tai lee una captura de la Ficha Gubernamental del MDC de GTAHUB y escribe los cuatro mensajes del reconocimiento facial con FaceSDK (/me, /do, /me, /do), listos para pegar en el chat. También prepara el Informe Técnico TI y, si el caso lo requiere, la Solicitud de Orden de Busca y Captura para entregarlos juntos.

Es la versión web de [Tai](https://github.com/SX110903/facesdk), en https://facesdk-web.vercel.app: hace lo mismo desde el navegador, sin instalar nada. La captura se lee en tu equipo, dentro del navegador, y no se sube a ningún sitio. Tai no hace reconocimiento facial ni analiza rostros: FaceSDK es solo el nombre del programa dentro del rol. No es una herramienta oficial de GTAHUB.

![Ficha Gubernamental de ejemplo con datos inventados](docs/img/ficha-ejemplo.png)

Captura de ejemplo con datos inventados. Es el tipo de imagen que espera Tai.

## Uso

Abre la Ficha Gubernamental en el MDC y pásale la captura a Tai de una de estas formas:

- Ctrl+V en cualquier parte de la página, con la captura en el portapapeles (por ejemplo, después de Win+Mayús+S).
- «Capturar el juego»: eliges la ventana del juego y Tai lee la ficha en ese momento. Toma una sola imagen y deja de compartirla. El juego tiene que estar en modo ventana o sin bordes: a pantalla completa no manda imagen mientras estás en el navegador.
- Arrastrar el archivo a la página.
- «Abrir…» para elegir el archivo, o «Pegar del portapapeles».

Acepta PNG, JPG, BMP, GIF y WEBP de hasta 20 MB. Vale la pantalla entera: Tai busca la ficha dentro de la captura.

Tai rellena nombre, código, género, edad, raza, residencia, ByC activos, BOLO y arrestos. Todos los campos se pueden editar. Debajo del código, y de cualquier dato que no haya leído con seguridad, sale ese trozo de la captura ampliado, para compararlo sin ir a buscarlo. Al cambiar un campo, los mensajes se actualizan.

Para copiar los mensajes, pulsa «Copiar siguiente» o la barra espaciadora: copia el siguiente que falte, en orden, y los puntos de al lado marcan cuántos llevas. Cada mensaje tiene además su botón Copiar y un contador de caracteres. Si a un mensaje le falta un dato, sale un hueco como `[código]` y no se puede copiar hasta que lo rellenes; si es el siguiente, la barra espaciadora te dice qué falta en vez de saltárselo. Mientras se lee otra captura no se copia nada, porque los mensajes aún son de la anterior. Pega los cuatro en el chat en orden.

Atajos, fuera de los campos de texto:

- Espacio: copiar el siguiente mensaje.
- Ctrl+1 a Ctrl+4: copiar el mensaje 1, 2, 3 o 4.
- Ctrl+5: copiar el Informe TI.
- Ctrl+6: copiar la Solicitud de Busca y Captura.
- Ctrl+S: guardar en PDF el Informe TI o, si es para una Búsqueda y Captura, los dos documentos.
- Ctrl+V: pegar una captura.

En la app de escritorio Ctrl+N empieza un documento nuevo; el navegador se queda ese atajo para abrir una ventana, así que aquí se usa el botón «Nuevo documento».

Con una ficha de datos inventados, el resultado es este:

```
/me abre el clip en la laptop, lo pausa en el rostro del sujeto y extrae el fotograma como imagen. Inicia el programa FaceSDK y sube la imagen de #PLMX en un archivo codificado en TIFF al programa.
/do FaceSDK comenzaría a comparar todos los rostros con la base de datos a nivel estatal. La pantalla iría indicando 30%... 60%... 80%... 100%. ROSTRO ENCONTRADO. Se ha encontrado una similitud con un rostro en la base de datos.
/me abre la ficha que devuelve el programa, compara su foto con el fotograma, guarda ambos en la carpeta de la causa y cierra FaceSDK.
/do La Ficha Gubernamental mostraría: Dario Fuentes, #PLMX, masculino, 21 años, caucásica, residencia Adams. Constaría 0 ByC activos, 0 BOLO y 6 arrestos. Archivos guardados en la carpeta de la causa.
```

Si la ficha es de una mujer, el primer mensaje dice "en el rostro de la sujeta". Si la foto de la ficha no carga (el MDC muestra "Editar ficha" en su lugar), el tercero pasa a ser "abre la ficha que devuelve el programa, la guarda junto al fotograma en la carpeta de la causa y cierra FaceSDK." Con un solo ByC, arresto o año se usa el singular.

El nombre del programa (FaceSDK) y el alcance de la búsqueda (estatal) se cambian en «Plantilla».

### Informe TI

Debajo de los mensajes está el Informe Técnico TI de reconocimiento facial, con la misma plantilla que [fiscalia-documento](https://fiscalia-documento.vercel.app/). Tai lo rellena con lo que ya sabe para que escribas lo mínimo:

- Lo pone Tai: nombre, apellido, ID, fecha y hora (en UTC, las del momento de generarlo), la foto recortada de la ficha, su pie y unas observaciones con los datos de la ficha. Si corriges un dato de la ficha, el informe se actualiza.
- Se escribe una vez y se recuerda en este navegador: agente resolutor y solicitante, como «Nombre [placa]».
- Se escribe en cada caso: ticket, coincidencia (%) y, si quieres, el enlace de los roles. Lo que pongas en «Añadir observaciones» aparece en «NOTAS / CORROBORACIÓN», después del texto que Tai saca de la ficha.

Si al copiar o guardar el informe falta algo, Tai lo pregunta antes, todo junto: el ticket, la coincidencia, quién firma y quién lo pide si aún no están, y cualquier dato de la ficha que no haya leído. Así el informe nunca sale con huecos.

Copiar informe (Ctrl+5) deja el informe como imagen en el portapapeles, listo para pegar con Ctrl+V donde lo entregues. Si el navegador no deja copiar imágenes, Tai lo descarga como PNG y te lo dice. Guardar PDF… lo guarda como PDF de una página, con la misma imagen. Ver informe lo abre para cambiar cualquier campo escribiendo encima, poner otra foto (pégala con Ctrl+V o arrástrala) y guardarlo como PDF o como PNG. Abrir en Fiscalía abre fiscalia-documento con el informe ya relleno, por si prefieres terminarlo allí.

[Ver el informe exportado de ejemplo](docs/img/informe-ti.png)

### Solicitud de Orden de Busca y Captura

1. Marca «Es para una Búsqueda y Captura» debajo del Informe TI. Escribe el número de causa, el fiscal solicitante y los hechos. Tai recuerda al fiscal y copia el número de causa en «Investigación relacionada» del informe.
2. Busca cada delito por su nombre o número de artículo. Por ejemplo, al elegir el 8.7 se incorpora como «Código Penal, Art. 8.7», con el nombre y la gravedad de la tabla. Si ya sabes los números, escríbelos todos a la vez («8.7, 8.21») y pulsa Intro. Debajo de cada delito sale lo que dice de él el Código Penal y, en los que se suelen confundir, cuándo se pone. Al buscar o elegir uno de los de disparos a funcionarios (8.6, 8.7, 8.14 y 8.21), salen los casos que aclara el servidor, cada uno con un botón que pone sus artículos. El buscador incluye los 153 artículos del Código Penal de GTAHUB consultado el 17/12/2026. Si necesitas transcribir una entrada de otra edición, usa «Añadir a mano».
3. El Informe Técnico TI aparece como primera prueba. Puedes añadir enlaces y descripciones a las demás. Si el reconocimiento facial es la única prueba, Tai lo señala en ámbar.
4. Abre «Ver solicitud» para revisar los datos, las medidas solicitadas y la firma. La resolución judicial queda en blanco para el tribunal.
5. Pulsa «Guardar los dos PDF…» o Ctrl+S. Si falta algún dato, Tai te lo pide de una vez. Si los documentos nombran a personas distintas, te enseña ambos nombres y códigos antes de guardar. Salen dos archivos de una página, con el nombre y el código de la persona en el nombre del archivo.

[Ver la solicitud exportada de ejemplo](docs/img/solicitud-byc.png)

Usa «Nuevo documento» para pasar al caso siguiente. Tai conserva tus datos habituales y pide confirmación si queda algo sin copiar o sin guardar. Si en ese caso cierras o recargas la pestaña, el navegador también pregunta antes.

## Navegadores

Tai web está hecha para el navegador de un ordenador, con el juego en otra ventana. Se ha probado en Chrome. En Chrome y Edge, «Guardar…» deja elegir el nombre y la carpeta; en los navegadores que no lo permiten, los archivos van a la carpeta de descargas.

La primera vez la página descarga el lector de texto, unos 15 MB, y enseña el progreso. Después queda guardado en el navegador y las siguientes visitas leen desde el primer momento.

## Si Tai no lee la captura

- Haz la captura a tamaño real, con la ficha entera dentro y sin nada encima. Las imágenes que reenvía Discord llegan reducidas: mejor la original.
- Si la ficha sale pequeña o algo tapa uno de sus extremos, Tai lo dice en la barra de estado y marca todos los campos para revisar.
- Si un valor acaba antes que los demás, como cuando algo tapa el final de la columna, ese campo sale marcado.
- Compara los campos marcados con su recorte ampliado y corrige a mano lo que haga falta.

Pulsa «Informar de un problema». Se copia un diagnóstico con la versión, el navegador y el estado del lector de texto, y se abre la página donde puedes pegarlo y explicar qué ha pasado. El diagnóstico no lleva la captura ni los datos de la ficha.

## Privacidad

- La captura se lee con un OCR que corre en tu navegador. No sale de tu equipo: la página son archivos estáticos alojados en Vercel, sin servidor propio, sin cuentas, sin cookies y sin estadísticas.
- Lo único que se guarda está en el almacenamiento local del navegador, con la clave `tai.ajustes`: el nombre del programa, el alcance, el agente resolutor, el solicitante y su departamento, el fiscal, el tribunal y el lugar de firma. Se borra al borrar los datos del sitio.
- «Abrir en Fiscalía» lleva los datos del informe detrás de la `#` de la dirección. El navegador no manda esa parte a ningún servidor: solo la lee la página de fiscalia-documento, en tu navegador.

## Desarrollo

Hace falta Node.js 22.12 o posterior.

```sh
npm ci
npm run dev
npm test
npm run build
```

`npm run dev` y `npm run build` copian antes los archivos de ONNX Runtime Web a `public/ocr`. `vercel.json` pasa los tests antes de cada despliegue y pone las cabeceras que hacen falta en producción: la política de seguridad de contenidos y el aislamiento entre orígenes (COOP y COEP), sin el que el OCR lee con un solo hilo.

El banco de pruebas del OCR lee fichas dibujadas con datos conocidos en varias variantes (tal cual, reducidas, ampliadas, en JPEG, dentro de una pantalla completa, recortadas muy justas o por el borde de la pantalla, en vista previa de Discord, con filtros de color y con el chat encima) y dice cuántos campos salen bien, cuántos mal sin aviso y cuántos marcados para revisar:

```sh
TAI_BENCH=1 npx vitest run bench/smoke.test.ts
```

En PowerShell, `$env:TAI_BENCH=1; npx vitest run bench/smoke.test.ts`. Los resultados quedan en `bench/corpus/out/informe.txt`; más detalle en [bench/corpus/README.md](bench/corpus/README.md).

Para probar con capturas reales, que no se suben porque llevan datos de jugadores, ponlas en `capturas-reales/` (está en `.gitignore`) y ejecuta lo de abajo. Si junto a `foo.png` dejas un `foo.json` con los datos que debería leer, como en los tests de escritorio, compara campo a campo; si no, cuenta cuántos lee.

```sh
TAI_CAPTURAS=capturas-reales npx vitest run bench/realCaptures.test.ts
```

Falla si algún campo sale mal sin aviso. Cómo está hecha la web y por qué, en [docs/arquitectura.md](docs/arquitectura.md).

## Créditos

- Lector de texto: modelos PP-OCRv5 de [PaddleOCR](https://github.com/PaddlePaddle/PaddleOCR), con licencia Apache 2.0 (ver `public/paddle/LEEME.txt`), sobre [ONNX Runtime Web](https://onnxruntime.ai/), con licencia MIT.
- Fuentes Inter y Caveat, con licencia SIL Open Font License (`public/fonts`).
- El sello y la plantilla de los documentos son los de [fiscalia-documento](https://github.com/SX110903/fiscalia-documento).

El código de Tai web tiene licencia MIT: ver [LICENSE](LICENSE). Los modelos, ONNX Runtime Web y las fuentes conservan sus licencias, citadas arriba.
