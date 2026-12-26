import { Module } from '@nestjs/common';
import { DatabaseModule } from './database/database.module';
import { HealthModule } from './health/health.module';

/**
 * Root module of the booking API. Feature modules are added stage by stage.
 *
 * @remarks See {@link http://localhost:3002/docs/architecture/overview | Architecture overview}.
 */
@Module({
  imports: [DatabaseModule, HealthModule],
})
export class AppModule {}
