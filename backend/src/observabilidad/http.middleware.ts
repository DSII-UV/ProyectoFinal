import { Injectable, Logger, NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { MetricasService } from './metricas.service';

/**
 * Por cada petición: registra la métrica y escribe una línea de log JSON
 * con método, ruta, estado y duración. La ruta es el patrón de Express
 * (/reservas/:codigo), no la URL, para no crear una serie por código.
 */
@Injectable()
export class HttpMiddleware implements NestMiddleware {
  private readonly logger = new Logger('HTTP');

  constructor(private readonly metricas: MetricasService) {}

  use(req: Request, res: Response, next: NextFunction): void {
    const inicio = process.hrtime.bigint();
    res.on('finish', () => {
      const segundos = Number(process.hrtime.bigint() - inicio) / 1e9;
      const route = rutaDe(req);
      this.metricas.registrar(req.method, route, res.statusCode, segundos);
      if (route === '/metrics' || route === '/health') return; // ruido de sondas
      const evento = {
        msg: 'petición',
        method: req.method,
        route,
        url: req.originalUrl.split('?')[0],
        status: res.statusCode,
        ms: Math.round(segundos * 1000),
      };
      if (res.statusCode >= 500) this.logger.error(evento);
      else if (res.statusCode >= 400) this.logger.warn(evento);
      else this.logger.log(evento);
    });
    next();
  }
}

export function rutaDe(req: Request): string {
  const patron = (req.route as { path?: string } | undefined)?.path;
  if (!patron) return 'sin_ruta';
  return `${req.baseUrl ?? ''}${patron}`;
}
