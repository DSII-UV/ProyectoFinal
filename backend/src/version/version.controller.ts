import { Controller, Get } from '@nestjs/common';
import { existsSync, readFileSync } from 'fs';
import { join } from 'path';

export type AppVersion = {
  version: string;
  commit: string;
  build?: string;
};

/**
 * Lee version.json (lo genera el Dockerfile / release.yml).
 * Si no existe usa APP_VERSION y GIT_COMMIT, y por último dev/local.
 */
export function readVersion(
  file = join(process.cwd(), 'version.json'),
): AppVersion {
  if (existsSync(file)) {
    return JSON.parse(readFileSync(file, 'utf8')) as AppVersion;
  }
  return {
    version: process.env.APP_VERSION ?? 'dev',
    commit: process.env.GIT_COMMIT ?? 'local',
  };
}

@Controller('version')
export class VersionController {
  @Get()
  getVersion(): AppVersion {
    return readVersion();
  }
}
