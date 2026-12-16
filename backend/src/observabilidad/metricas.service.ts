import { Injectable } from '@nestjs/common';
import {
  collectDefaultMetrics,
  Counter,
  Gauge,
  Histogram,
  Registry,
} from 'prom-client';
import { readVersion } from '../version/version.controller';

/** Métricas en formato Prometheus para GET /metrics. */
@Injectable()
export class MetricasService {
  readonly registro = new Registry();

  private readonly peticiones = new Counter({
    name: 'http_requests_total',
    help: 'Peticiones HTTP atendidas',
    labelNames: ['method', 'route', 'status'],
    registers: [this.registro],
  });

  private readonly duracion = new Histogram({
    name: 'http_request_duration_seconds',
    help: 'Duración de las peticiones HTTP en segundos',
    labelNames: ['method', 'route', 'status'],
    buckets: [0.01, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5],
    registers: [this.registro],
  });

  constructor() {
    collectDefaultMetrics({ register: this.registro });
    const { version, commit } = readVersion();
    new Gauge({
      name: 'app_info',
      help: 'Versión y commit en ejecución',
      labelNames: ['version', 'commit'],
      registers: [this.registro],
    }).set({ version, commit }, 1);
  }

  registrar(method: string, route: string, status: number, segundos: number) {
    const etiquetas = { method, route, status: String(status) };
    this.peticiones.inc(etiquetas);
    this.duracion.observe(etiquetas, segundos);
  }

  get contentType(): string {
    return this.registro.contentType;
  }

  texto(): Promise<string> {
    return this.registro.metrics();
  }
}
