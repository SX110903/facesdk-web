import { Observable } from './observable';

/**
 * Una acción con su condición, como el ICommand de escritorio: el botón se apaga cuando
 * canExecute da false y se entera por raiseCanExecuteChanged. Como en escritorio, execute no
 * vuelve a mirar la condición. Devuelve la promesa para que quien lo lance recoja los fallos.
 */
export class DelegateCommand<T = void> extends Observable {
  constructor(
    private readonly action: (parameter: T) => void | Promise<void>,
    private readonly condition: (parameter: T) => boolean = () => true,
  ) {
    super();
  }

  canExecute(parameter: T): boolean {
    return this.condition(parameter);
  }

  async execute(parameter: T): Promise<void> {
    await this.action(parameter);
  }

  raiseCanExecuteChanged(): void {
    this.notify('canExecute');
  }
}
