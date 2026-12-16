import { EventEmitter } from 'events';
import type { NextFunction, Request, Response } from 'express';
import { HttpMiddleware, rutaDe } from './http.middleware';
import { MetricasController } from './metricas.controller';
import { MetricasService } from './metricas.service';

describe('Métricas', () => {
  it('expone contadores, histogramas, métricas del proceso y la versión', async () => {
    const m = new MetricasService();
    m.registrar('GET', '/catalogo', 200, 0.02);
    const texto = await m.texto();
    expect(m.contentType).toContain('text/plain');
    expect(texto).toContain(
      'http_requests_total{method="GET",route="/catalogo",status="200"} 1',
    );
    expect(texto).toContain('http_request_duration_seconds_bucket');
    expect(texto).toContain('process_cpu_seconds_total');
    expect(texto).toMatch(/app_info\{version="[^"]+",commit="[^"]+"\} 1/);
  });

  it('GET /metrics responde el texto con su content-type', async () => {
    const m = new MetricasService();
    const res = { type: jest.fn(), send: jest.fn() };
    res.type.mockReturnValue(res);
    await new MetricasController(m).metrics(res as unknown as Response);
    expect(res.type).toHaveBeenCalledWith(m.contentType);
    expect(res.send).toHaveBeenCalledWith(
      expect.stringContaining('# HELP http_requests_total'),
    );
  });

  describe('rutaDe', () => {
    it('usa el patrón de la ruta, no la URL', () => {
      expect(
        rutaDe({
          baseUrl: '',
          route: { path: '/reservas/:codigo' },
        } as unknown as Request),
      ).toBe('/reservas/:codigo');
      expect(
        rutaDe({
          baseUrl: '/api',
          route: { path: '/x' },
        } as unknown as Request),
      ).toBe('/api/x');
    });

    it('las URL sin ruta se agrupan en una sola serie', () => {
      expect(rutaDe({} as Request)).toBe('sin_ruta');
    });
  });

  describe('HttpMiddleware', () => {
    const peticion = (status: number, path = '/reservas/:codigo') => {
      const metricas = { registrar: jest.fn() };
      const mw = new HttpMiddleware(metricas as unknown as MetricasService);
      const logger = (mw as unknown as { logger: Record<string, jest.Mock> })
        .logger;
      for (const nivel of ['log', 'warn', 'error']) {
        logger[nivel] = jest.fn();
      }
      const res = Object.assign(new EventEmitter(), { statusCode: status });
      const req = {
        method: 'GET',
        originalUrl: '/reservas/HB-1?x=1',
        baseUrl: '',
        route: { path },
      };
      const next: NextFunction = jest.fn();
      mw.use(req as unknown as Request, res as unknown as Response, next);
      expect(next).toHaveBeenCalled();
      res.emit('finish');
      return { metricas, logger };
    };

    it('registra la métrica y un log por petición según el estado', () => {
      const ok = peticion(200);
      expect(ok.metricas.registrar).toHaveBeenCalledWith(
        'GET',
        '/reservas/:codigo',
        200,
        expect.any(Number),
      );
      expect(ok.logger.log).toHaveBeenCalledWith(
        expect.objectContaining({ url: '/reservas/HB-1', status: 200 }),
      );
      expect(peticion(409).logger.warn).toHaveBeenCalled();
      expect(peticion(503).logger.error).toHaveBeenCalled();
    });

    it('no llena los logs con las sondas de /health y /metrics', () => {
      const { metricas, logger } = peticion(200, '/health');
      expect(metricas.registrar).toHaveBeenCalled();
      expect(logger.log).not.toHaveBeenCalled();
    });
  });
});
