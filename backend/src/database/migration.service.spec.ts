import { DatabaseService } from './database.service';
import { MigrationService } from './migration.service';
import { readdirSync, readFileSync } from 'fs';

jest.mock('fs', () => ({
  ...jest.requireActual<typeof import('fs')>('fs'),
  readdirSync: jest.fn(),
  readFileSync: jest.fn(),
}));

describe('MigrationService', () => {
  let query: jest.Mock;
  let service: MigrationService;

  const responder = (aplicadas: string[]) =>
    query.mockImplementation((sql: string) =>
      Promise.resolve({
        rows: sql.startsWith('SELECT')
          ? aplicadas.map((name) => ({ name }))
          : [],
      }),
    );

  const inserciones = () =>
    query.mock.calls
      .filter(([sql]: [string]) => sql.startsWith('INSERT'))
      .map(([, params]: [string, string[]]) => params[0]);

  beforeEach(() => {
    query = jest.fn();
    service = new MigrationService({ query } as unknown as DatabaseService);
    (readdirSync as jest.Mock).mockReturnValue([
      '002_b.sql',
      '001_a.sql',
      'notas.txt',
    ]);
    (readFileSync as jest.Mock).mockReturnValue('SELECT 1;');
  });

  it('aplica las migraciones pendientes en orden e ignora lo que no es .sql', async () => {
    responder([]);
    await service.onModuleInit();
    expect(inserciones()).toEqual(['001_a.sql', '002_b.sql']);
  });

  it('omite las migraciones ya aplicadas', async () => {
    responder(['001_a.sql']);
    await service.onModuleInit();
    expect(inserciones()).toEqual(['002_b.sql']);
  });
});
