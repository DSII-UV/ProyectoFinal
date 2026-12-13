import { mkdtempSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { readVersion, VersionController } from './version.controller';

describe('VersionController', () => {
  const env = process.env;
  afterEach(() => {
    process.env = env;
  });

  it('lee version.json cuando existe', () => {
    const dir = mkdtempSync(join(tmpdir(), 'version-'));
    const file = join(dir, 'version.json');
    writeFileSync(file, JSON.stringify({ version: '1.2.3', commit: 'abc123' }));
    expect(readVersion(file)).toEqual({ version: '1.2.3', commit: 'abc123' });
  });

  it('usa las variables de entorno si no hay archivo', () => {
    process.env = { ...env, APP_VERSION: '0.9.0', GIT_COMMIT: 'def456' };
    expect(readVersion('/no/existe/version.json')).toEqual({
      version: '0.9.0',
      commit: 'def456',
    });
  });

  it('devuelve dev/local por defecto', () => {
    process.env = { ...env };
    delete process.env.APP_VERSION;
    delete process.env.GIT_COMMIT;
    expect(new VersionController().getVersion()).toEqual({
      version: 'dev',
      commit: 'local',
    });
  });
});
