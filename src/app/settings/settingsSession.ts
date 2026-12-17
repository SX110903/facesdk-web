import type { SettingsStore } from './settingsStore';
import type { UserSettings } from './userSettings';

/** Los ajustes en uso, compartidos por la página y los documentos, y guardados en cada cambio. */
export class SettingsSession {
  private settings: UserSettings;

  constructor(private readonly store: SettingsStore) {
    this.settings = store.load();
  }

  get current(): UserSettings {
    return this.settings;
  }

  /** Devuelve false si no se pudo guardar; el cambio sigue valiendo mientras la página esté abierta. */
  update(change: (current: UserSettings) => UserSettings): boolean {
    this.settings = change(this.settings);
    return this.store.save(this.settings);
  }
}
