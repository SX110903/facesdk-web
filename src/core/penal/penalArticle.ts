export const Severity = {
  Minor: 'minor',
  Moderate: 'moderate',
  Serious: 'serious',
  Federal: 'federal',
} as const;

export type Severity = (typeof Severity)[keyof typeof Severity];

/**
 * Un artículo del Código Penal de San Andreas tal como figura en su tabla de sanciones.
 * La multa y la cárcel van como texto porque así vienen: con su símbolo, o «—» si no constan.
 * La descripción es la del propio código; la nota, cuándo se pone en la práctica, si Tai la tiene.
 */
export class PenalArticle {
  constructor(
    readonly number: string,
    readonly name: string,
    readonly fine: string,
    readonly jail: string,
    readonly severity: Severity,
    readonly description = '',
    readonly note = '',
  ) {}

  /** Cómo se cita en un escrito: «Código Penal, Art. 8.7». */
  get citation(): string {
    return 'Código Penal, Art. ' + this.number;
  }

  get severityName(): string {
    return PenalArticle.nameOf(this.severity);
  }

  /** La multa y la cárcel en una línea. La cárcel va sin unidad porque el código no la da. */
  get sanction(): string {
    return `Multa: ${this.fine} · Cárcel: ${this.jail}`;
  }

  /** La gravedad con las palabras del propio código, que no son las de la plantilla de la web. */
  static nameOf(severity: Severity): string {
    return severityNames[severity];
  }
}

const severityNames: Record<Severity, string> = {
  minor: 'Leve',
  moderate: 'Moderado',
  serious: 'Grave',
  federal: 'Federal',
};
