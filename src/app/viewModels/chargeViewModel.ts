import { PenalArticle, Severity } from '../../core/penal/penalArticle';
import { PenalCode } from '../../core/penal/penalCode';
import { Observable } from './observable';

/**
 * Un delito de la solicitud. Sale del Código Penal o se escribe a mano, y en los dos casos se
 * puede retocar: el código cambia sin aviso y la tabla que lleva Tai puede quedarse atrás.
 */
export class ChargeViewModel extends Observable {
  /** Las gravedades del Código Penal, por si hay que elegir una a mano. */
  static readonly severities: readonly string[] = Object.values(Severity).map((s) => PenalArticle.nameOf(s));

  private readonly state: { number: number; article: string; name: string; severity: string };

  constructor(article: string, name: string, severity: string) {
    super();
    this.state = { number: 0, article, name, severity };
  }

  static from(article: PenalArticle): ChargeViewModel {
    return new ChargeViewModel(article.citation, article.name, article.severityName);
  }

  /** El puesto que ocupa en la tabla de la solicitud, empezando por 1. Lo pone ChargeSelection. */
  get number(): number {
    return this.state.number;
  }

  set number(value: number) {
    this.change(this.state, 'number', value);
  }

  /** La tipificación, citada con documento y número: «Código Penal, Art. 8.7». */
  get article(): string {
    return this.state.article;
  }

  set article(value: string) {
    this.change(this.state, 'article', value ?? '');
  }

  get name(): string {
    return this.state.name;
  }

  set name(value: string) {
    this.change(this.state, 'name', value ?? '');
  }

  get severity(): string {
    return this.state.severity;
  }

  set severity(value: string) {
    this.change(this.state, 'severity', value ?? '');
  }

  /** El artículo del código al que remite la tipificación, aunque se haya retocado a mano. */
  get reference(): PenalArticle | null {
    const number = /art(?:ículo|iculo)?\.?\s*(\p{Nd}+(?:\.\p{Nd}+)+)/iu.exec(this.state.article)?.[1];
    return number === undefined ? null : PenalCode.find(number);
  }

  /** Una fila sin artículo ni nombre todavía no es un delito. */
  get isBlank(): boolean {
    return this.state.article.trim().length === 0 && this.state.name.trim().length === 0;
  }
}
