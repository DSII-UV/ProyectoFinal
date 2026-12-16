import { JsonLogger } from './json-logger';

describe('JsonLogger', () => {
  const crear = () => {
    const out: string[] = [];
    const err: string[] = [];
    const logger = new JsonLogger(
      { service: 'api' },
      (l) => out.push(l),
      (l) => err.push(l),
    );
    const leer = (arr: string[]) =>
      arr.map((l) => JSON.parse(l) as Record<string, unknown>);
    return { logger, out: () => leer(out), err: () => leer(err) };
  };

  it('escribe una línea JSON con nivel, hora, campos base y contexto', () => {
    const { logger, out } = crear();
    logger.log('arrancó', 'Bootstrap');
    const [linea] = out();
    expect(linea).toMatchObject({
      level: 'info',
      service: 'api',
      context: 'Bootstrap',
      msg: 'arrancó',
    });
    expect(Date.parse(linea.time as string)).not.toBeNaN();
  });

  it('acepta objetos como campos estructurados', () => {
    const { logger, out } = crear();
    logger.warn({ msg: 'petición', status: 404 }, 'HTTP');
    expect(out()[0]).toMatchObject({ level: 'warn', status: 404 });
  });

  it('los errores van a stderr con la traza', () => {
    const { logger, out, err } = crear();
    logger.error('falló', 'traza...', 'DB');
    logger.fatal(new Error('se cayó'));
    expect(out()).toHaveLength(0);
    expect(err()[0]).toMatchObject({
      level: 'error',
      msg: 'falló',
      stack: 'traza...',
      context: 'DB',
    });
    expect(err()[1]).toMatchObject({ level: 'fatal', msg: 'se cayó' });
    expect(err()[1].stack).toContain('se cayó');
  });

  it('debug y verbose sin contexto', () => {
    const { logger, out } = crear();
    logger.debug(42);
    logger.verbose('detalle');
    expect(out().map((l) => [l.level, l.msg, l.context])).toEqual([
      ['debug', '42', undefined],
      ['verbose', 'detalle', undefined],
    ]);
  });

  it('por defecto escribe en stdout y stderr', () => {
    const stdout = jest
      .spyOn(process.stdout, 'write')
      .mockImplementation(() => true);
    const stderr = jest
      .spyOn(process.stderr, 'write')
      .mockImplementation(() => true);
    const logger = new JsonLogger();
    logger.log('hola');
    logger.error('chao');
    expect(stdout).toHaveBeenCalledWith(expect.stringContaining('"hola"'));
    expect(stderr).toHaveBeenCalledWith(expect.stringContaining('"chao"'));
    stdout.mockRestore();
    stderr.mockRestore();
  });
});
