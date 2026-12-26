import { Controller, Get } from '@nestjs/common';

/**
 * Liveness endpoint of the mock external system.
 *
 * @remarks See {@link http://localhost:3002/docs/getting-started#mock-external | Mock external system}.
 */
@Controller('health')
export class HealthController {
  /**
   * Reports that the mock external system process is running.
   *
   * @returns `status`, `service` and an ISO timestamp.
   * @remarks See {@link http://localhost:3002/docs/getting-started#mock-external | Mock external system}.
   */
  @Get()
  check(): { status: 'ok'; service: 'mock-external'; timestamp: string } {
    return {
      status: 'ok',
      service: 'mock-external',
      timestamp: new Date().toISOString(),
    };
  }
}
