import { Controller, Get, Header, Res } from '@nestjs/common';
import type { Response } from 'express';
import { MetricasService } from './metricas.service';

@Controller('metrics')
export class MetricasController {
  constructor(private readonly metricas: MetricasService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  async metrics(@Res() res: Response): Promise<void> {
    res.type(this.metricas.contentType).send(await this.metricas.texto());
  }
}
