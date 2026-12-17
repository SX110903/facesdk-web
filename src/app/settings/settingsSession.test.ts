import { describe, expect, it } from 'vitest';
import { RoleTemplate } from '../../core/roles/roleTemplate';
import { MemoryStorage, Workbench } from '../testing/workbench';
import { SettingsSession } from './settingsSession';
import { SettingsStore } from './settingsStore';

describe('SettingsSession', () => {
  // Dos pestañas de Tai comparten el localStorage, pero cada una lo leyó al abrirse.
  it('a change in one tab keeps what another tab saved after it opened', () => {
    const storage = new MemoryStorage();
    const older = new SettingsSession(new SettingsStore(storage));
    const newer = new SettingsSession(new SettingsStore(storage));

    newer.update((current) => current.with({ agent: 'Ana Ruiz [1234]', prosecutor: 'Elena Soto' }));
    const stale = older.current.with({ requester: 'Luis Vega' });
    older.update(() => stale);
    older.update((current) => current.with({ template: new RoleTemplate('CaraMatch', 'nacional') }));

    const saved = new SettingsStore(storage).load();
    expect(saved.agent).toBe('Ana Ruiz [1234]');
    expect(saved.prosecutor).toBe('Elena Soto');
    expect(saved.requester).toBe('Luis Vega');
    expect(saved.template).toEqual(new RoleTemplate('CaraMatch', 'nacional'));
    expect([older.current.agent, older.current.prosecutor]).toEqual(['', '']);
  });

  // Lo que enseña una pestaña es lo que usa en sus mensajes y documentos, hasta que se vuelva a abrir.
  it('a tab keeps the program and the agent it shows when it saves a change after another tab', async () => {
    const storage = new MemoryStorage();
    const first = new Workbench({ storage });
    const second = new Workbench({ storage });
    await first.readSampleAsync();
    first.report.agent = 'Ana Ruiz [1234]';

    second.main.program = 'CaraMatch';
    second.report.agent = 'Iker Soto [5678]';
    first.report.requester = 'Luis Vega';

    expect(first.main.program).toBe('FaceSDK');
    expect(first.main.lines[0].text).toContain('FaceSDK');
    expect(first.report.agent).toBe('Ana Ruiz [1234]');
    const saved = new SettingsStore(storage).load();
    expect([saved.template.program, saved.agent, saved.requester]).toEqual(['CaraMatch', 'Iker Soto [5678]', 'Luis Vega']);
  });

  it('the agent typed in another tab is still there when Tai opens again', () => {
    const storage = new MemoryStorage();
    const first = new Workbench({ storage });
    const second = new Workbench({ storage });

    second.report.agent = 'Ana Ruiz [1234]';
    second.warrant.prosecutor = 'Elena Soto';
    first.main.program = 'CaraMatch';

    const reopened = new Workbench({ storage });
    expect(reopened.report.agent).toBe('Ana Ruiz [1234]');
    expect(reopened.warrant.prosecutor).toBe('Elena Soto');
    expect(reopened.main.program).toBe('CaraMatch');
    expect(reopened.main.showWelcome).toBe(false);
  });

  // El programa y el ámbito van en la misma plantilla, pero cada pestaña cambia solo uno.
  it('«Programa» and «Base de datos a nivel» changed in different tabs both stay', () => {
    const storage = new MemoryStorage();
    const first = new Workbench({ storage });
    const second = new Workbench({ storage });

    second.main.scope = 'federal';
    first.main.program = 'CaraMatch';
    second.main.scope = 'nacional';

    const reopened = new Workbench({ storage });
    expect([reopened.main.program, reopened.main.scope]).toEqual(['CaraMatch', 'nacional']);
  });

  it('a change that could not be saved still holds after the next one, until it can be saved', () => {
    const storage = new MemoryStorage();
    new SettingsSession(new SettingsStore(storage)).update((current) => current.with({ agent: 'Ana Ruiz [1234]' }));
    let full = true;
    const session = new SettingsSession(
      new SettingsStore({
        getItem: (key) => storage.getItem(key),
        setItem: (key, value) => {
          if (full) {
            throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
          }

          storage.setItem(key, value);
        },
      }),
    );

    session.update((current) => current.with({ agent: 'Iker Soto [5678]' }));
    session.update((current) => current.with({ requester: 'Luis Vega' }));
    expect(session.current.agent).toBe('Iker Soto [5678]');

    full = false;
    session.update((current) => current.with({ prosecutor: 'Elena Soto' }));
    const saved = new SettingsStore(storage).load();
    expect([saved.agent, saved.requester, saved.prosecutor]).toEqual(['Iker Soto [5678]', 'Luis Vega', 'Elena Soto']);
  });

  it('without storage to read, every change stays in memory', () => {
    const refusing = {
      getItem: () => null,
      setItem: () => {
        throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
      },
    };
    const session = new SettingsSession(new SettingsStore(refusing));

    session.update((current) => current.with({ agent: 'Ana Ruiz [1234]' }));
    session.update((current) => current.with({ requester: 'Luis Vega' }));

    expect(session.current.agent).toBe('Ana Ruiz [1234]');
    expect(session.current.requester).toBe('Luis Vega');
  });
});
