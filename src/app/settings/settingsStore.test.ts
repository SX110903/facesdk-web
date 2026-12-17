import { describe, expect, it } from 'vitest';
import { TiReport } from '../../core/informes/tiReport';
import { WarrantRequest } from '../../core/informes/warrantRequest';
import { RoleTemplate } from '../../core/roles/roleTemplate';
import { MemoryStorage } from '../testing/workbench';
import { SettingsSession } from './settingsSession';
import { SettingsStore } from './settingsStore';
import { UserSettings } from './userSettings';

const sample = new UserSettings(
  new RoleTemplate('CaraMatch', 'nacional'),
  'Ana Ruiz [1234]',
  'Luis Vega',
  'Fiscalía',
  'Elena Soto',
  'Tribunal de Paleto',
  'Paleto Bay',
);

function storing(text: string): SettingsStore {
  const storage = new MemoryStorage();
  storage.setItem('tai.ajustes', text);
  return new SettingsStore(storage);
}

// Como el localStorage lleno o bloqueado de una navegación privada.
const refusing = {
  getItem: () => null,
  setItem: () => {
    throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
  },
};

describe('SettingsStore', () => {
  it('saves and loads the same settings', () => {
    const storage = new MemoryStorage();

    expect(new SettingsStore(storage).save(sample)).toBe(true);

    expect(new SettingsStore(storage).load()).toEqual(sample);
  });

  it('writes the same keys as the desktop version', () => {
    const storage = new MemoryStorage();
    new SettingsStore(storage).save(sample);

    const json = storage.getItem('tai.ajustes')!;
    expect(json).toContain('"programa": "CaraMatch"');
    expect(json).toContain('"ambito": "nacional"');
    expect(json).toContain('"agente": "Ana Ruiz [1234]"');
    expect(json).toContain('"solicitante": "Luis Vega"');
    expect(json).toContain('"departamentoSolicitante": "Fiscalía"');
  });

  it('remembers who asks for the warrants and where', () => {
    const storage = new MemoryStorage();
    new SettingsStore(storage).save(sample);

    const json = storage.getItem('tai.ajustes')!;
    expect(json).toContain('"fiscal": "Elena Soto"');
    expect(json).toContain('"tribunal": "Tribunal de Paleto"');
    expect(json).toContain('"lugarFirma": "Paleto Bay"');
  });

  it('reads what the desktop version 1.1 wrote', () => {
    const settings = storing(`{
      "programa": "FaceSDK",
      "ambito": "estatal",
      "agente": "Ana Ruiz [1234]",
      "solicitante": "",
      "departamentoSolicitante": "Fiscalía"
    }`).load();

    expect(settings.template).toEqual(RoleTemplate.default);
    expect(settings.agent).toBe('Ana Ruiz [1234]');
    expect(settings.requester).toBe('');
    expect(settings.requesterDepartment).toBe('Fiscalía');
    expect(settings.prosecutor).toBe('');
    expect(settings.court).toBe(WarrantRequest.court);
    expect(settings.signPlace).toBe(WarrantRequest.signPlace);
  });

  it('nothing stored gives the defaults', () => {
    const settings = new SettingsStore(new MemoryStorage()).load();

    expect(settings).toEqual(UserSettings.default);
    expect(settings.template).toEqual(RoleTemplate.default);
    expect(settings.requesterDepartment).toBe(TiReport.requesterDepartment);
  });

  it('something broken gives the defaults', () => {
    expect(storing('{ "programa": ').load()).toEqual(UserSettings.default);
    expect(storing('"agente"').load()).toEqual(UserSettings.default);
  });

  it('missing keys fall back to the defaults', () => {
    const settings = storing('{ "agente": "  Ana Ruiz [1234]  " }').load();

    expect(settings.agent).toBe('Ana Ruiz [1234]');
    expect(settings.template).toEqual(RoleTemplate.default);
    expect(settings.requesterDepartment).toBe(TiReport.requesterDepartment);
  });

  it('something oversized is ignored', () => {
    expect(storing('{ "agente": "' + 'a'.repeat(20_000) + '" }').load()).toEqual(UserSettings.default);
  });

  it('says when it cannot write', () => {
    expect(new SettingsStore(refusing).save(UserSettings.default)).toBe(false);
    expect(new SettingsStore(null).save(UserSettings.default)).toBe(false);
  });

  it('the session keeps the last value even if saving fails', () => {
    const session = new SettingsSession(new SettingsStore(refusing));

    const saved = session.update((current) => current.with({ agent: 'Ana Ruiz [1234]' }));

    expect(saved).toBe(false);
    expect(session.current.agent).toBe('Ana Ruiz [1234]');
  });
});
