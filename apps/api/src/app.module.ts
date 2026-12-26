import { Module } from '@nestjs/common';
import { DatabaseModule } from './database/database.module';
import { HealthModule } from './health/health.module';
import { AuthModule } from './modules/auth/auth.module';
import { BusinessesModule } from './modules/businesses/businesses.module';
import { HallsModule } from './modules/halls/halls.module';

/**
 * Root module of the booking API. Feature modules are added stage by stage.
 *
 * @remarks See {@link http://localhost:3002/docs/architecture/overview | Architecture overview}.
 */
@Module({
  imports: [DatabaseModule, HealthModule, AuthModule, BusinessesModule, HallsModule],
})
export class AppModule {}
