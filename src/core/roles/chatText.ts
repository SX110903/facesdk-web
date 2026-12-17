// Lo mismo que char.IsWhiteSpace || char.IsControl y la categoría Format de .NET.
const spaceOrControl = /[\p{Z}\p{Cc}]/u;
const format = /\p{Cf}/u;

/**
 * Limpia lo que acaba en el chat del juego. Un salto de línea dentro de un campo haría que
 * al pegar se enviasen dos mensajes, y el segundo podría ser otro comando.
 */
export class ChatText {
  static readonly maxFieldLength = 60;

  static clean(text: string | null | undefined, maxLength: number = ChatText.maxFieldLength): string {
    if (!text) {
      return '';
    }

    let clean = '';
    let pendingSpace = false;

    // Por unidades UTF-16, como en escritorio: las dos mitades de un emoji pasan tal cual.
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (spaceOrControl.test(c)) {
        pendingSpace = clean.length > 0;
        continue;
      }

      if (format.test(c)) {
        continue;
      }

      if (pendingSpace) {
        clean += ' ';
        pendingSpace = false;
      }

      clean += c;
    }

    const result = clean.replace(/^[/ ]+/, '').trimEnd();
    return result.length <= maxLength ? result : cut(result, maxLength);
  }
}

// Sin partir un emoji ni otro carácter que ocupe dos posiciones.
function cut(text: string, maxLength: number): string {
  const last = text.charCodeAt(maxLength - 1);
  const length = last >= 0xd800 && last <= 0xdbff ? maxLength - 1 : maxLength;
  return text.slice(0, length).trimEnd();
}
