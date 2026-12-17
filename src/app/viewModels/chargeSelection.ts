import type { PenalArticle } from '../../core/penal/penalArticle';
import { PenalCode } from '../../core/penal/penalCode';
import { officerArticles, officerCases, type OfficerCase } from '../../core/penal/penalNotes';
import { ChargeViewModel } from './chargeViewModel';
import { DelegateCommand } from './delegateCommand';
import { Observable, Signal } from './observable';

const maxMatches = 6;

/**
 * Los delitos de una solicitud y el buscador con el que se eligen del Código Penal. Es el mismo
 * en la página, en el diálogo que pide lo que falta y en la propia solicitud.
 */
export class ChargeSelection extends Observable {
  /** De cuándo es la tabla en la que se busca, para decírselo a quien no encuentre un delito. */
  static readonly source = 'Código Penal consultado el ' + PenalCode.consultedOn;

  /** Ha cambiado la lista o lo escrito en alguno de sus delitos. */
  readonly changed = new Signal();
  readonly addCommand = new DelegateCommand<PenalArticle>((article) => this.add(article));
  readonly removeCommand = new DelegateCommand<ChargeViewModel>((charge) => this.remove(charge));
  readonly addByHandCommand = new DelegateCommand(() => this.addByHand());
  readonly addCaseCommand = new DelegateCommand<OfficerCase>((entry) => this.addCase(entry));

  private readonly state = { search: '' };
  private readonly list: ChargeViewModel[] = [];
  private readonly listening = new Map<ChargeViewModel, () => void>();
  private found: readonly PenalArticle[] = [];

  get chosen(): readonly ChargeViewModel[] {
    return this.list;
  }

  /** Lo que se escribe en el buscador: un nombre («robo») o un número («8.7»). */
  get search(): string {
    return this.state.search;
  }

  set search(value: string) {
    if (this.change(this.state, 'search', value ?? '')) {
      this.updateMatches();
    }
  }

  /** Los artículos que casan con lo escrito y aún no están elegidos. */
  get matches(): readonly PenalArticle[] {
    return this.found;
  }

  get hasMatches(): boolean {
    return this.found.length > 0;
  }

  /** Se ha escrito algo y el código que lleva Tai no lo trae: toca añadirlo a mano. */
  get nothingFound(): boolean {
    return this.state.search.trim().length > 0 && this.found.length === 0;
  }

  /** Hay al menos un delito de verdad; las filas en blanco no cuentan. */
  get hasAny(): boolean {
    return this.list.some((charge) => !charge.isBlank);
  }

  add(article: PenalArticle): void {
    if (!this.isChosen(article)) {
      this.append(ChargeViewModel.from(article));
    }

    this.search = '';
  }

  /**
   * Para Intro en el buscador: entra el primero de la lista o, si se han escrito varios números,
   * todos. Los números que el código no trae se quedan escritos, para corregirlos o ponerlos a mano.
   */
  addFirstMatch(): void {
    const list = PenalCode.listIn(this.state.search);
    if (list === null) {
      if (this.found.length > 0) {
        this.add(this.found[0]!);
      }

      return;
    }

    for (const article of [...this.found]) {
      this.append(ChargeViewModel.from(article));
    }

    this.search = list.filter((number) => PenalCode.find(number) === null).join(', ');
  }

  /**
   * Las aclaraciones para cuando se dispara a funcionarios, a la vista en cuanto se busca o se
   * elige uno de sus artículos.
   */
  get officerCases(): readonly OfficerCase[] {
    const numbers = [...this.found.map((article) => article.number), ...this.list.map((charge) => charge.reference?.number)];
    return numbers.some((number) => number !== undefined && officerArticles.has(number)) ? officerCases : [];
  }

  /** Pone de una vez los artículos de uno de esos casos, sin repetir los que ya estén. */
  addCase(entry: OfficerCase): void {
    for (const number of entry.articles) {
      const article = PenalCode.find(number);
      if (article !== null && !this.isChosen(article)) {
        this.append(ChargeViewModel.from(article));
      }
    }

    this.search = '';
  }

  /** Una fila para escribir el delito a mano, con lo buscado como nombre de partida. */
  addByHand(): void {
    this.append(new ChargeViewModel('', this.state.search.trim(), ''));
    this.search = '';
  }

  remove(charge: ChargeViewModel): void {
    const index = this.list.indexOf(charge);
    if (index < 0) {
      return;
    }

    this.list.splice(index, 1);
    this.listening.get(charge)?.();
    this.listening.delete(charge);
    this.onChosenChanged();
  }

  clear(): void {
    while (this.list.length > 0) {
      this.remove(this.list[this.list.length - 1]!);
    }

    this.search = '';
  }

  /** Deja los mismos delitos que la otra selección, con copias propias. */
  copyFrom(other: ChargeSelection): void {
    const copies = other.chosen.map((charge) => new ChargeViewModel(charge.article, charge.name, charge.severity));
    this.clear();
    for (const copy of copies) {
      this.append(copy);
    }
  }

  private append(charge: ChargeViewModel): void {
    this.listening.set(
      charge,
      charge.subscribe((property) => {
        if (property !== 'number') {
          this.notify('hasAny');
          this.notify('officerCases');
          this.changed.emit();
        }
      }),
    );
    this.list.push(charge);
    this.onChosenChanged();
  }

  private onChosenChanged(): void {
    this.list.forEach((charge, i) => {
      charge.number = i + 1;
    });

    this.notify('chosen');
    this.notify('hasAny');
    this.updateMatches();
    this.changed.emit();
  }

  // Se piden de más para que, quitados los ya elegidos, sigan saliendo los que caben. Con varios
  // números salen todos los que hay en el código, que son los que entrarán con Intro.
  private updateMatches(): void {
    const list = PenalCode.listIn(this.state.search);
    this.found =
      list !== null
        ? list.flatMap((number) => PenalCode.find(number) ?? []).filter((article) => !this.isChosen(article))
        : PenalCode.search(this.state.search, maxMatches + this.list.length)
            .filter((article) => !this.isChosen(article))
            .slice(0, maxMatches);
    for (const property of ['matches', 'hasMatches', 'nothingFound', 'officerCases']) {
      this.notify(property);
    }
  }

  private isChosen(article: PenalArticle): boolean {
    return this.list.some((charge) => charge.article === article.citation);
  }
}
