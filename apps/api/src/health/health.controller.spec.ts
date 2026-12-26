import type { Response } from 'express';
import { describe, expect, it, vi } from 'vitest';
import type { DatabaseService } from '../database/database.service';
import { HealthController } from './health.controller';

describe('HealthController', () => {
  it('returns 200 with database up when ping succeeds', async () => {
    const controller = new HealthController({
      ping: vi.fn(async () => true),
    } as unknown as DatabaseService);
    const response = { status: vi.fn() } as unknown as Response;

    const payload = await controller.check(response);
    expect(payload).toMatchObject({ status: 'ok', database: 'up' });
    expect(response.status).toHaveBeenCalledWith(200);
  });

  it('returns 503 with database down when PostgreSQL is unreachable', async () => {
    const controller = new HealthController({
      ping: vi.fn(async () => false),
    } as unknown as DatabaseService);
    const response = { status: vi.fn() } as unknown as Response;

    const payload = await controller.check(response);
    expect(payload).toMatchObject({ status: 'error', database: 'down' });
    expect(response.status).toHaveBeenCalledWith(503);
  });
});
