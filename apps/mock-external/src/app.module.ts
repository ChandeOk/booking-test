import { Module } from '@nestjs/common';
import { HealthController } from './health.controller';
import { UiController } from './ui/ui.controller';

/**
 * Root module of the mock external system. Integration endpoints are added in stage 9.
 *
 * @remarks See {@link http://localhost:3002/docs/getting-started#mock-external | Mock external system}.
 */
@Module({
  controllers: [HealthController, UiController],
})
export class AppModule {}
