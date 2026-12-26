import { Module } from '@nestjs/common';
import { BusinessesModule } from '../businesses/businesses.module';
import { ApiKeysController } from './api-keys.controller';
import { ApiKeysRepository } from './api-keys.repository';
import { ApiKeysService } from './api-keys.service';
import { ApiKeyGuard } from './guards/api-key.guard';
import { IncomingIntegrationsController } from './incoming-integrations.controller';
import { IncomingIntegrationsRepository } from './incoming-integrations.repository';
import { IncomingIntegrationsService } from './incoming-integrations.service';
import { WebhookDeliveriesController } from './webhook-deliveries.controller';
import { WebhookDeliveriesRepository } from './webhook-deliveries.repository';
import { WebhookDeliveriesService } from './webhook-deliveries.service';
import { WebhookDeliverySender } from './webhook-delivery.sender';
import { WebhookDeliveryWorker } from './webhook-delivery.worker';
import { WebhookEndpointsController } from './webhook-endpoints.controller';
import { WebhookEndpointsRepository } from './webhook-endpoints.repository';
import { WebhookEndpointsService } from './webhook-endpoints.service';

/**
 * Integrations module: outgoing webhook endpoints and delivery log, delivery worker and the incoming API with API keys.
 *
 * @remarks Imports `BusinessesModule` (repository for `BusinessMemberGuard` on admin routes). The worker runs inside
 * the API process on an interval; incoming routes are `@Public()` for the session guard and protected by `ApiKeyGuard`.
 * Outbox rows are written by booking transactions through `enqueueBookingWebhookDeliveries`. See
 * {@link http://localhost:3002/docs/integrations | Integrations}.
 */
@Module({
  imports: [BusinessesModule],
  controllers: [
    WebhookEndpointsController,
    WebhookDeliveriesController,
    ApiKeysController,
    IncomingIntegrationsController,
  ],
  providers: [
    WebhookEndpointsRepository,
    WebhookEndpointsService,
    WebhookDeliveriesRepository,
    WebhookDeliveriesService,
    WebhookDeliverySender,
    WebhookDeliveryWorker,
    ApiKeysRepository,
    ApiKeysService,
    ApiKeyGuard,
    IncomingIntegrationsRepository,
    IncomingIntegrationsService,
  ],
})
export class IntegrationsModule {}
