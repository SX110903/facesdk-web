import { RoleTemplate } from '../../core/roles/roleTemplate';
import type { SettingsStore } from './settingsStore';
import type { UserSettings } from './userSettings';

// Los ajustes uno a uno, como se guardan: el programa y el ámbito van en la misma plantilla, pero
// cada uno se cambia por su lado.
type Fields = ReturnType<typeof fieldsOf>;

/** Los ajustes en uso, compartidos por la página y los documentos, y guardados en cada cambio. */
export class SettingsSession {
  private settings: UserSettings;
  // Lo cambiado aquí que no se ha podido guardar: vale por encima de lo guardado hasta que se guarde.
  private unsaved: Partial<Fields> = {};

  constructor(private readonly store: SettingsStore) {
    this.settings = store.load();
  }

  get current(): UserSettings {
    return this.settings;
  }

  /** Devuelve false si no se pudo guardar; el cambio sigue valiendo mientras la página esté abierta. */
  update(change: (current: UserSettings) => UserSettings): boolean {
    const changed = change(this.settings);
    const before = fieldsOf(this.settings);
    const touched = Object.entries(fieldsOf(changed)).filter(([key, value]) => value !== before[key as keyof Fields]);
    this.unsaved = { ...this.unsaved, ...Object.fromEntries(touched) };
    this.settings = changed;

    // Otra pestaña ha podido guardar sus ajustes desde que se abrió esta: se guarda sobre lo que
    // escribió y solo lo cambiado aquí, para no borrárselo. Esta pestaña sigue con lo que enseña,
    // que es lo que usan sus mensajes. Si no se puede leer lo guardado, se guarda lo de esta.
    if (!this.store.save(withFields(this.store.load(changed), this.unsaved))) {
      return false;
    }

    this.unsaved = {};
    return true;
  }
}

function fieldsOf({ template, ...rest }: UserSettings) {
  return { ...rest, program: template.program, scope: template.scope };
}

function withFields(settings: UserSettings, { program, scope, ...rest }: Partial<Fields>): UserSettings {
  const template = new RoleTemplate(program ?? settings.template.program, scope ?? settings.template.scope);
  return settings.with({ ...rest, template });
}
