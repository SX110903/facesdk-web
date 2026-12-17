import { describe, expect, it } from 'vitest';
import { TiReport } from '../../core/informes/tiReport';
import { Workbench } from '../testing/workbench';

describe('Report sheet', () => {
  it('gives the sheet every text of the report, the photo as a data URL and whether the agent is missing', async () => {
    const bench = Workbench.withCapture();
    await bench.readSampleAsync();
    bench.report.ticket = '4821';

    const data = bench.report.toSheetData();

    expect(data).toMatchObject({
      ticket: '4821',
      firstName: 'Iker',
      lastName: 'Soto',
      id: '#KQRT',
      caption: 'Iker Soto #KQRT',
      agent: '',
      needsAgent: true,
      resolverDepartment: TiReport.resolverDepartment,
      requesterDepartment: TiReport.requesterDepartment,
      reason: TiReport.reason,
    });
    expect(data.photo).toMatch(/^data:image\/png;/);
    expect(data.observations).toBe(bench.report.observations.value);
  });

  it('takes the edits of the sheet by the name of each datum', () => {
    const report = Workbench.withCapture().report;

    report.edit('lastName', 'Ibáñez');
    report.edit('ticket', '4821');
    report.edit('agent', 'Ana Ruiz [1234]');

    expect(report.lastName.value).toBe('Ibáñez');
    expect(report.ticket).toBe('4821');
    expect(report.agent).toBe('Ana Ruiz [1234]');
    expect(report.toSheetData()).toMatchObject({ lastName: 'Ibáñez', ticket: '4821', needsAgent: false });
  });
});
