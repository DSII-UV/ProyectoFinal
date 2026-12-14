import { Controller, Get, HttpCode, HttpStatus, Res } from '@nestjs/common';
import type { Response } from 'express';
import { DatabaseService } from '../database/database.service';

export type HealthStatus = {
  status: 'ok' | 'error';
  database: 'up' | 'down';
  uptime: number;
};

@Controller('health')
export class HealthController {
  constructor(private readonly db: DatabaseService) {}

  @Get()
  @HttpCode(HttpStatus.OK)
  async check(
    @Res({ passthrough: true }) res: Response,
  ): Promise<HealthStatus> {
    const uptime = Math.round(process.uptime());
    try {
      await this.db.query('SELECT 1');
      return { status: 'ok', database: 'up', uptime };
    } catch {
      res.status(HttpStatus.SERVICE_UNAVAILABLE);
      return { status: 'error', database: 'down', uptime };
    }
  }
}
