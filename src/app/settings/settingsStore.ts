import { TiReport } from '../../core/informes/tiReport';
import { WarrantRequest } from '../../core/informes/warrantRequest';
import { ChatText } from '../../core/roles/chatText';
import { RoleTemplate } from '../../core/roles/roleTemplate';
import { UserSettings } from './userSettings';

const maxStoredLength = 16 * 1024;

/** Lo que se usa del almacenamiento del navegador; en las pruebas, uno en memoria. */
export type SettingsStorage = Pick<Storage, 'getItem' | 'setItem'>;

/** Las claves de ajustes.json de escritorio, para que se lea igual en las dos versiones. */
interface StoredSettings {
  programa?: unknown;
  ambito?: unknown;
  agente?: unknown;
  solicitante?: unknown;
  departamentoSolicitante?: unknown;
  fiscal?: unknown;
  tribunal?: unknown;
  lugarFirma?: unknown;
}

/**
 * Guarda los ajustes en el localStorage de la página, con las claves de escritorio. Si faltan o
 * están rotos se usan los valores de siempre: un ajuste estropeado nunca debe impedir usar Tai.
 */
export class SettingsStore {
  constructor(
    private readonly storage: SettingsStorage | null = browserStorage(),
    readonly key: string = 'tai.ajustes',
  ) {}

  /** Lo guardado, o fallback si no hay nada guardado o no se puede leer. */
  load(fallback: UserSettings = UserSettings.default): UserSettings {
    try {
      const text = this.storage?.getItem(this.key) ?? null;
      if (text === null || text.length > maxStoredLength) {
        return fallback;
      }

      const stored = JSON.parse(text) as unknown;
      if (typeof stored !== 'object' || stored === null || Array.isArray(stored)) {
        return fallback;
      }

      const s = stored as StoredSettings;
      return new UserSettings(
        new RoleTemplate(textOf(s.programa), textOf(s.ambito)),
        ChatText.clean(textOf(s.agente)),
        ChatText.clean(textOf(s.solicitante)),
        or(ChatText.clean(textOf(s.departamentoSolicitante)), TiReport.requesterDepartment),
        ChatText.clean(textOf(s.fiscal)),
        or(ChatText.clean(textOf(s.tribunal)), WarrantRequest.court),
        or(ChatText.clean(textOf(s.lugarFirma)), WarrantRequest.signPlace),
      );
    } catch {
      // JSON roto o un navegador que no deja leer el almacenamiento.
      return fallback;
    }
  }

  /** Devuelve false si no se pudo guardar; la página sigue funcionando igual. */
  save(settings: UserSettings): boolean {
    if (this.storage === null) {
      return false;
    }

    const stored: StoredSettings = {
      programa: settings.template.program,
      ambito: settings.template.scope,
      agente: settings.agent,
      solicitante: settings.requester,
      departamentoSolicitante: settings.requesterDepartment,
      fiscal: settings.prosecutor,
      tribunal: settings.court,
      lugarFirma: settings.signPlace,
    };

    try {
      this.storage.setItem(this.key, JSON.stringify(stored, null, 2));
      return true;
    } catch {
      // Almacenamiento lleno o bloqueado (navegación privada en algunos navegadores).
      return false;
    }
  }
}

// En una navegación privada estricta, solo con mirar localStorage ya salta un error.
function browserStorage(): SettingsStorage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

function textOf(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function or(value: string, fallback: string): string {
  return value.length > 0 ? value : fallback;
}
