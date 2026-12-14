import type { Response } from 'express';
import { DatabaseService } from '../database/database.service';
import { HealthController } from './health.controller';

describe('HealthController', () => {
  const setup = (query: jest.Mock) => {
    const status = jest.fn();
    const controller = new HealthController({
      query,
    } as unknown as DatabaseService);
    const response = { status } as unknown as Response;
    return { controller, response, status };
  };

  it('responde ok cuando la base de datos contesta', async () => {
    const { controller, response, status } = setup(
      jest.fn().mockResolvedValue({ rows: [] }),
    );

    const result = await controller.check(response);

    expect(result).toMatchObject({ status: 'ok', database: 'up' });
    expect(status).not.toHaveBeenCalled();
  });

  it('responde 503 cuando la base de datos no contesta', async () => {
    const { controller, response, status } = setup(
      jest.fn().mockRejectedValue(new Error('sin conexión')),
    );

    const result = await controller.check(response);

    expect(result).toMatchObject({ status: 'error', database: 'down' });
    expect(status).toHaveBeenCalledWith(503);
  });
});
