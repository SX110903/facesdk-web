# Arquitectura de Tai web

Tai web es la versión para navegador de [Tai](https://github.com/SX110903/facesdk). Lee una captura de la Ficha Gubernamental del MDC de GTAHUB y prepara los cuatro mensajes del reconocimiento facial (/me, /do, /me, /do), el Informe Técnico TI y, si hace falta, la Solicitud de Orden de Busca y Captura. Hace lo mismo que la app de escritorio, con los mismos textos y documentos, sin instalar nada.

## Objetivos

- Todas las funciones de la app de escritorio: lectura de la ficha, campos editables con los dudosos resaltados, los cuatro mensajes con su contador y su botón Copiar, la plantilla (programa y alcance), el Informe TI (copiar como imagen, PDF, ver y editar, cambiar la foto), la Solicitud de Busca y Captura (causa, fiscal, hechos, Código Penal, pruebas, los dos PDF), Nuevo documento, los atajos de teclado, el tema oscuro e «Informar de un problema».
- Un OCR más fiable que el de escritorio con capturas reales, y rápido: menos de 1 s desde que se pega la captura hasta tener los campos, medido en un PC normal con el motor ya cargado. Se mide con el banco de `bench/` y, con capturas reales que no se suben al repositorio, con `bench/realCaptures.test.ts`.
- Que pegar los roles cueste lo mínimo: una tecla copia el mensaje siguiente.

## Lo que no hace

- No sube las capturas a ningún servidor. Todo se procesa en el navegador; Vercel solo sirve archivos estáticos.
- No escribe en el juego. El navegador solo puede dejar el texto en el portapapeles.
- No se instala ni se actualiza: siempre se sirve la última versión.
- No hace reconocimiento facial. FaceSDK es solo el nombre del programa dentro del rol.

## Pila

Vite, React y TypeScript, publicado como web estática en Vercel. Vitest para los tests. El OCR corre en un Web Worker para no bloquear la página. No hay backend.

## Estructura

```
src/core/       Port de Tai.Core: modelo de OCR, lectura de la ficha, mensajes, textos de los documentos y Código Penal. Sin DOM.
src/ocr/        Imagen y OCR en el navegador: decodificar, localizar la ficha y leerla con PaddleOCR en un worker.
src/app/        Estado de la página (port de los ViewModels), ajustes y diagnóstico. Sin React.
src/documents/  Las hojas del Informe TI y de la Solicitud, y su exportación a PNG, PDF y portapapeles.
src/ui/         Componentes de React que enlazan con src/app.
bench/          Fichas generadas con datos inventados y el banco de pruebas del OCR.
```

Los nombres del código están en inglés, salvo *ficha*. Los textos de la interfaz están en español.

## Flujo de datos

```
imagen (pegar, arrastrar, abrir, capturar el juego)
  -> límites (20 MB, 40 MP, proporción 20:1) y decodificación
  -> localizar la ficha dentro de la captura y recortarla
  -> CaptureReader (tres pasadas, como en escritorio) + relectura de campos
  -> FichaReading: ficha, notas y de dónde salió cada valor
  -> la página: campos editables, trozo ampliado junto a cada campo dudoso
  -> RoleGenerator -> 4 mensajes -> portapapeles
  -> Informe TI y Solicitud -> PNG, PDF, portapapeles
```

## OCR

El lector de la ficha (`FichaReader`, `CaptureReader`, `RowStitcher`) se porta tal cual con sus tests: trabaja con la geometría de las palabras, no con el orden del texto, y no depende del motor. Lo nuevo está alrededor:

1. **Localizar la ficha.** La barra amarilla de «Ficha Gubernamental» marca el ancho y la posición de la ficha. Si aparece, la captura se recorta a la ficha, así que vale una captura de pantalla completa. Si algo tapa un extremo de la barra (el chat, una notificación), el recorte se ensancha por ese lado hasta lo que mide la barra entera. El lado lo dice el logo azul del extremo izquierdo: si se ve, lo tapado es el derecho; si no, el izquierdo, y también el derecho si junto a él no se ve el margen de la ventana. Si donde va el logo hay algo que no es azul pero a su izquierda se ve el margen, puede ser el logo bajo un filtro cálido o un icono del juego, así que tampoco se sabe qué lado falta. Si no se sabe cuánto falta por cada lado, se ensancha por los dos y todos los campos llevan el aviso «Algo tapa un extremo de la ficha». Si la barra mide menos de tres cuartos de lo normal (una vista previa reducida), todos los campos llevan el aviso de ficha pequeña. Las fichas mucho más grandes de lo normal se reducen antes de leerlas. Si no aparece la barra, o el recorte da menos de tres campos, se lee la imagen entera.
2. **Cada línea a la misma altura.** El detector busca las líneas a la resolución de la captura y el reconocedor las lee todas a 48 px de alto, así que una vista previa de Discord al 75 % se lee igual que la captura entera.
3. **Relectura de campos.** El código se vuelve a leer en su recuadro como una sola línea, solo con `#`, mayúsculas y dígitos. Los números dudosos, solo con dígitos. Cuando dos lecturas no coinciden, el campo queda marcado; si coinciden y la relectura es segura, el aviso sobra y se quita. Lo leído con poca confianza también queda marcado, igual que un valor que acaba antes que los demás (van alineados a la derecha): algo tapa su final.
4. **De dónde salió cada valor.** `FichaReading` guarda el recuadro de cada valor. La página lo usa para enseñar el trozo de captura ampliado junto al campo.
5. **Motor elegido por medidas: PaddleOCR.** Se compararon Tesseract (el mismo motor y modelo `spa` que en escritorio) y PaddleOCR (PP-OCRv5 mobile sobre ONNX Runtime Web) con el banco de `bench/`: 201 lecturas de 40 fichas dibujadas a varias escalas, en JPEG y sobre fondo de juego.

   | Motor | Campos bien | Mal sin aviso | Avisos de más | Mediana por ficha |
   | ----- | ----------- | ------------- | ------------- | ----------------- |
   | Tesseract | 1766/1809 (97,6 %) | 9 | 148 | 270 ms |
   | PaddleOCR | 1802/1809 (99,6 %) | 2 | 28 | 180 ms (Node) / 330 ms (Chrome, 4 hilos) |

   Tesseract confundía letras del código entre sí (la G con la O, igual en la tabla que bajo la foto), y eso no hay forma de detectarlo. PaddleOCR acierta los 201 códigos. A cambio, la primera visita descarga unos 15 MB comprimidos (28 MB sin comprimir: 13 de modelos y 15 de ONNX Runtime) en vez de unos 2, y para usar varios hilos la página necesita aislamiento entre orígenes (cabeceras COOP y COEP). Sin él lee con un hilo, en algo más de un segundo.

   Esa comparación se hizo al elegir el motor. Las cifras de ahora, variante por variante, están en [bench/corpus/README.md](../bench/corpus/README.md).
6. **Precarga.** El worker y los modelos se cargan al abrir la página, sin bloquearla, y quedan en la caché del navegador. La primera vez la página enseña cuánto falta. Todo se sirve desde la propia web, sin CDN.

## Página

Una sola pantalla. A la izquierda, la captura (pegar con Ctrl+V, arrastrar, Abrir…, Capturar el juego) y sobre ella los recuadros de lo leído. A la derecha, los campos. Debajo, los cuatro mensajes y «Copiar siguiente» (Espacio), que copia el primero que aún no se ha copiado y enseña por cuál va. Si a ese le falta un dato, dice cuál y no copia nada: en el chat van en orden. Mientras se lee otra captura no se copia ningún mensaje, porque aún son de la anterior. Después, la tarjeta del Informe TI y la casilla de Busca y Captura.

Un solo botón destaca en cada paso: capturar hasta que hay ficha, luego copiar o guardar y, cuando el documento ya ha salido, empezar otro. Espacio es de Tai también con el foco en un botón al que se ha llegado con el ratón; en uno al que se ha llegado con el tabulador, y en los campos de texto, hace lo de siempre.

«Capturar el juego» usa `getDisplayMedia` y pide una ventana: deja fuera la propia pestaña y las pantallas enteras. Se toma un fotograma y se corta la emisión enseguida. Si aun así se elige la pantalla entera y solo hay un monitor, no se lee, porque en ella sale Tai y no el juego. Si en cinco segundos no llega ningún fotograma (una ventana minimizada no los manda, ni el juego a pantalla completa mientras se está en el navegador), también se corta y se avisa.

Atajos: Ctrl+V pegar, Ctrl+1 a Ctrl+4 copiar cada mensaje, Ctrl+5 copiar el informe, Ctrl+6 copiar la solicitud, Ctrl+S guardar el PDF que toca (el informe, o los dos documentos si es para una Búsqueda y Captura) en vez de la página, Espacio copiar el siguiente (fuera de los campos de texto). Ctrl+N no: el navegador lo guarda para abrir otra ventana y la página no lo recibe, así que Nuevo documento va solo con su botón.

Los ajustes que en escritorio van en `ajustes.json` (programa, alcance, agente, solicitante, fiscal, tribunal, lugar de firma) se guardan en `localStorage`. Cada pestaña escribe solo lo que ha cambiado ella sobre lo que haya guardado otra, así que con dos pestañas abiertas una no borra lo de la otra.

## Documentos

Las hojas del Informe TI y de la Solicitud se dibujan en HTML y CSS con las mismas medidas, fuentes (Caveat para la firma) y sello que la app de escritorio. Se exportan a PNG dibujándolas en un canvas, a PDF de una página con esa imagen, y al portapapeles como imagen con `ClipboardItem`.

Al guardar, primero se elige dónde y luego se dibuja, como en escritorio: el selector de archivos solo se abre mientras dura el clic, y dibujar una hoja puede tardar más. Chrome vacía el archivo elegido en cuanto se elige; si luego no se puede dibujar, Tai lo dice. Con qué se dibuja (jsPDF y html2canvas) va en archivos aparte que se cargan después de abrir la página, sin retrasarla. Mientras sale un documento, sus botones se apagan con `aria-disabled`, que no le quita el foco a quien va con el teclado.

## Privacidad y seguridad

- Las capturas no salen del navegador y no se guardan.
- Sin analítica ni cookies.
- Cabeceras de seguridad en `vercel.json`: CSP que solo permite la propia web (más `wasm-unsafe-eval` y `blob:` para el worker), `X-Content-Type-Options`, `Referrer-Policy` y `Permissions-Policy`.
- Todo texto que entra en un mensaje pasa por `ChatText.clean`, como en escritorio, para que no pueda colar un salto de línea.

## Decisiones

- **Web estática, sin servidor de OCR.** Un servidor añadiría latencia, coste y la obligación de tratar capturas ajenas. En el navegador la captura no viaja.
- **Vite y no Next.js.** No hay rutas ni renderizado en servidor; una página estática carga antes y se despliega igual en Vercel.
- **Port fiel del núcleo antes que reescribirlo.** El lector de escritorio está probado con capturas reales. Sus tests se portan para que la web lea igual o mejor, nunca peor.
- **Los archivos del OCR se revalidan.** Los de `assets/` llevan su huella en el nombre y se guardan un año; los modelos y ONNX Runtime no, así que el navegador pregunta si han cambiado y recibe un 304. Así un despliegue nunca mezcla un modelo nuevo con un lector viejo.
- **Los tests antes de cada despliegue.** Vercel ejecuta `npm test` antes de construir: si algo falla, no se publica.
