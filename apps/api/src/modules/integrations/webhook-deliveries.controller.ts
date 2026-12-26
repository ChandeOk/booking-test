import {
  type WebhookDeliveriesQuery,
  type WebhookDelivery,
  webhookDeliveriesQuerySchema,
} from '@booking/contracts';
import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CurrentTenant } from '../../common/tenant/current-tenant.decorator';
import type { TenantScope } from '../../common/tenant/tenant-scope';
import { AuthGuard } from '../auth/guards/auth.guard';
import { BusinessMemberGuard } from '../auth/guards/business-member.guard';
import { WebhookDeliveriesService } from './webhook-deliveries.service';

/**
 * Admin HTTP endpoints for the webhook delivery log under `/api/businesses/:businessId/webhook-deliveries`.
 *
 * @remarks Every route requires a session and business membership (`AuthGuard` + `BusinessMemberGuard`); both `owner`
 * and `admin` read the log and retry dead-letter deliveries. See
 * {@link http://localhost:3002/docs/integrations/outgoing-webhooks#api | Outgoing webhook API}.
 */
@Controller('businesses/:businessId/webhook-deliveries')
@UseGuards(AuthGuard, BusinessMemberGuard)
export class WebhookDeliveriesController {
  constructor(private readonly webhookDeliveriesService: WebhookDeliveriesService) {}

  /**
   * `GET /api/businesses/:businessId/webhook-deliveries?status=&eventType=` — lists deliveries of the business.
   *
   * @param tenantScope - Tenant scope resolved by `BusinessMemberGuard`.
   * @param deliveryFilter - Query validated by `webhookDeliveriesQuerySchema` `{ status?, eventType? }`.
   * @returns Delivery entities ordered by creation instant descending with stored payload, attempts and last response/error.
   * @remarks See {@link http://localhost:3002/docs/integrations/outgoing-webhooks#api | Outgoing webhook API}.
   */
  @Get()
  listDeliveries(
    @CurrentTenant() tenantScope: TenantScope,
    @Query({ schema: webhookDeliveriesQuerySchema }) deliveryFilter: WebhookDeliveriesQuery,
  ): Promise<WebhookDelivery[]> {
    return this.webhookDeliveriesService.listDeliveries(tenantScope, deliveryFilter);
  }

  /**
   * `POST /api/businesses/:businessId/webhook-deliveries/:deliveryId/retry` — redelivers a dead-letter delivery.
   *
   * @param tenantScope - Tenant scope resolved by `BusinessMemberGuard`.
   * @param deliveryId - Delivery id from the route.
   * @returns Updated delivery entity with `status: 'pending'` and `attempts: 0` (`200 OK`).
   * @throws {DomainError} `WEBHOOK_DELIVERY_NOT_FOUND` (404) for a malformed or foreign id, `CONFLICT` (409) when the delivery is not `failed`.
   * @remarks The worker picks up the delivery on its next poll with a fresh retry cycle. See {@link http://localhost:3002/docs/integrations/outgoing-webhooks#dead-letter | Dead letter and manual redelivery}.
   */
  @Post(':deliveryId/retry')
  @HttpCode(HttpStatus.OK)
  retryDelivery(
    @CurrentTenant() tenantScope: TenantScope,
    @Param('deliveryId') deliveryId: string,
  ): Promise<WebhookDelivery> {
    return this.webhookDeliveriesService.retryDelivery(tenantScope, deliveryId);
  }
}
