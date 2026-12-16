import { LoggerService, LogLevel } from '@nestjs/common';

type Salida = (linea: string) => void;

/**
 * Logger que escribe una línea JSON por evento en stdout (stderr para
 * errores). Render muestra esas líneas en su pestaña Logs y se pueden
 * filtrar por nivel, contexto o campos (p. ej. status de una petición).
 */
export class JsonLogger implements LoggerService {
  constructor(
    private readonly base: Record<string, unknown> = {},
    private readonly out: Salida = (l) => process.stdout.write(l + '\n'),
    private readonly err: Salida = (l) => process.stderr.write(l + '\n'),
  ) {}

  log(message: unknown, ...params: unknown[]) {
    this.escribir('info', message, params);
  }
  error(message: unknown, ...params: unknown[]) {
    this.escribir('error', message, params);
  }
  warn(message: unknown, ...params: unknown[]) {
    this.escribir('warn', message, params);
  }
  debug(message: unknown, ...params: unknown[]) {
    this.escribir('debug', message, params);
  }
  verbose(message: unknown, ...params: unknown[]) {
    this.escribir('verbose', message, params);
  }
  fatal(message: unknown, ...params: unknown[]) {
    this.escribir('fatal', message, params);
  }

  private escribir(
    level: LogLevel | 'info',
    message: unknown,
    params: unknown[],
  ) {
    // Nest pasa el contexto como último parámetro (string) y, en los errores,
    // la traza como penúltimo.
    const extra = [...params];
    const context =
      typeof extra[extra.length - 1] === 'string'
        ? (extra.pop() as string)
        : undefined;
    const stack = typeof extra[0] === 'string' ? extra[0] : undefined;

    const campos =
      message !== null &&
      typeof message === 'object' &&
      !(message instanceof Error)
        ? (message as Record<string, unknown>)
        : { msg: message instanceof Error ? message.message : String(message) };

    const linea = JSON.stringify({
      time: new Date().toISOString(),
      level,
      ...this.base,
      ...(context ? { context } : {}),
      ...campos,
      ...(stack ? { stack } : {}),
      ...(message instanceof Error && message.stack
        ? { stack: message.stack }
        : {}),
    });
    if (level === 'error' || level === 'fatal') this.err(linea);
    else this.out(linea);
  }
}
