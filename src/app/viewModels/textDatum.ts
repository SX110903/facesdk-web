import { MissingDatum } from './missingDatum';

/**
 * Un dato que se escribe: en una línea, en varias si es un texto largo como los hechos, o
 * eligiéndolo de una lista corta cuando no vale cualquier cosa, como el género.
 */
export class TextDatum extends MissingDatum {
  private readonly state: { value: string };

  /**
   * hint: un ejemplo de lo que se espera, como marca de agua del campo. choices: los valores
   * posibles cuando no vale cualquier texto. isLong: varias líneas, con saltos de línea.
   */
  constructor(
    label: string,
    readonly hint: string,
    value: string,
    private readonly applyValue: (value: string) => void,
    readonly choices: readonly string[] | null = null,
    readonly isLong: boolean = false,
  ) {
    super(label);
    this.state = { value };
  }

  get hasChoices(): boolean {
    return this.choices !== null;
  }

  get value(): string {
    return this.state.value;
  }

  set value(value: string) {
    if (this.change(this.state, 'value', value ?? '')) {
      this.notify('isFilled');
    }
  }

  get isFilled(): boolean {
    return this.state.value.trim().length > 0;
  }

  apply(): void {
    this.applyValue(this.state.value.trim());
  }
}
