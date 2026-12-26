import { type HealthResponse, healthResponseSchema } from '@booking/contracts';
import { Controller, Get, HttpStatus, Res } from '@nestjs/common';
import type { Response } from 'express';
import { DatabaseService } from '../database/database.service';
import { Public } from '../modules/auth/decorators/public.decorator';

/**
 * Exposes liveness and readiness information for the API.
 *
 * @remarks Public route: marked with `@Public()` so the global `AuthGuard` skips the session check. See {@link http://localhost:3002/docs/getting-started#health-check | Health check}.
 */
@Controller('health')
export class HealthController {
  constructor(private readonly databaseService: DatabaseService) {}

  /**
   * Reports API and PostgreSQL availability.
   *
   * @param response - Express response used to answer `200` when ready and `503` otherwise.
   * @returns Health payload with `status`, `database` and an ISO timestamp.
   * @remarks See {@link http://localhost:3002/docs/getting-started#health-check | Health check}.
   */
  @Public()
  @Get()
  async check(@Res({ passthrough: true }) response: Response): Promise<HealthResponse> {
    const isDatabaseUp = await this.databaseService.ping();
    const healthStatus = isDatabaseUp ? 'ok' : 'error';
    const databaseStatus = isDatabaseUp ? 'up' : 'down';

    response.status(isDatabaseUp ? HttpStatus.OK : HttpStatus.SERVICE_UNAVAILABLE);

    return healthResponseSchema.parse({
      status: healthStatus,
      database: databaseStatus,
      timestamp: new Date().toISOString(),
    });
  }
}
