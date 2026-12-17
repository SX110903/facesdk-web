/** Quien escucha los cambios de un modelo: recibe el nombre de la propiedad que ha cambiado. */
export type Listener = (property: string) => void;

/**
 * Un modelo que avisa de sus cambios, como INotifyPropertyChanged de escritorio. La página se
 * engancha con useSyncExternalStore(model.subscribe, () => model.version).
 */
export abstract class Observable {
  private readonly listeners = new Set<Listener>();
  private changes = 0;

  /** Cambia en cada aviso: así sabe React que tiene que volver a pintar. */
  get version(): number {
    return this.changes;
  }

  /** Con flecha para poder pasarla tal cual a useSyncExternalStore. */
  readonly subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  protected notify(property: string): void {
    this.changes++;
    for (const listener of [...this.listeners]) {
      listener(property);
    }
  }

  /** Como Set de escritorio: cambia el valor y avisa solo si es otro. Devuelve si ha cambiado. */
  protected change<S extends object, K extends keyof S & string>(state: S, key: K, value: S[K], property: string = key): boolean {
    if (Object.is(state[key], value)) {
      return false;
    }

    state[key] = value;
    this.notify(property);
    return true;
  }

  /** Repite los avisos de otro modelo como propios, para que quien escucha a este se entere. */
  protected relay(source: Observable, prefix: string): () => void {
    return source.subscribe((property) => this.notify(`${prefix}.${property}`));
  }
}

/** Un evento sin datos, como los EventHandler de escritorio. */
export class Signal {
  private readonly listeners = new Set<() => void>();

  add(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  emit(): void {
    for (const listener of [...this.listeners]) {
      listener();
    }
  }
}
