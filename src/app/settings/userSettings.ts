import { TiReport } from '../../core/informes/tiReport';
import { WarrantRequest } from '../../core/informes/warrantRequest';
import { RoleTemplate } from '../../core/roles/roleTemplate';

type UserSettingsInit = Partial<Omit<UserSettings, 'with' | 'equals'>>;

/**
 * Lo que Tai recuerda entre usos: la plantilla del rol, quién firma los informes y quién pide
 * las órdenes de busca y captura, ante qué tribunal y desde dónde.
 */
export class UserSettings {
  static readonly default = new UserSettings(
    RoleTemplate.default,
    '',
    '',
    TiReport.requesterDepartment,
    '',
    WarrantRequest.court,
    WarrantRequest.signPlace,
  );

  constructor(
    readonly template: RoleTemplate,
    readonly agent: string,
    readonly requester: string,
    readonly requesterDepartment: string,
    readonly prosecutor: string,
    readonly court: string,
    readonly signPlace: string,
  ) {}

  with(changes: UserSettingsInit): UserSettings {
    const next = { ...this, ...changes };
    return new UserSettings(
      next.template,
      next.agent,
      next.requester,
      next.requesterDepartment,
      next.prosecutor,
      next.court,
      next.signPlace,
    );
  }

  /** La igualdad por valor del record de escritorio. */
  equals(other: UserSettings): boolean {
    return (
      this.template.equals(other.template) &&
      this.agent === other.agent &&
      this.requester === other.requester &&
      this.requesterDepartment === other.requesterDepartment &&
      this.prosecutor === other.prosecutor &&
      this.court === other.court &&
      this.signPlace === other.signPlace
    );
  }
}
