import { Module } from '@nestjs/common';
import { HealthController } from './health.controller';
import { IncomingClientService } from './integrations/incoming-client.service';
import { MockExternalStore } from './store/mock-external.store';
import { UiController } from './ui/ui.controller';
import { WebhooksController } from './webhooks/webhooks.controller';

/**
 * Root module of the mock external system: webhook inbox, server-rendered UI and the incoming API client.
 *
 * @remarks See {@link http://localhost:3002/docs/integrations/mock-external | Mock external system}.
 */
@Module({
  controllers: [HealthController, UiController, WebhooksController],
  providers: [MockExternalStore, IncomingClientService],
})
export class AppModule {}
