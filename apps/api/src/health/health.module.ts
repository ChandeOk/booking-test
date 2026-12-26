import { Module } from '@nestjs/common';
import { HealthController } from './health.controller';

/**
 * Health module that wires `GET /api/health`.
 *
 * @remarks See {@link http://localhost:3002/docs/getting-started#health-check | Health check}.
 */
@Module({
  controllers: [HealthController],
})
export class HealthModule {}
