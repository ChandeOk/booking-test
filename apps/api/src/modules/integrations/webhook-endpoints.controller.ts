import {
  type CreateWebhookEndpointInput,
  createWebhookEndpointSchema,
  type UpdateWebhookEndpointInput,
  updateWebhookEndpointSchema,
  type WebhookEndpoint,
  type WebhookEndpointWithSecret,
} from '@booking/contracts';
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { CurrentTenant } from '../../common/tenant/current-tenant.decorator';
import type { TenantScope } from '../../common/tenant/tenant-scope';
import { AuthGuard } from '../auth/guards/auth.guard';
import { BusinessMemberGuard } from '../auth/guards/business-member.guard';
import { WebhookEndpointsService } from './webhook-endpoints.service';

/**
 * Admin HTTP endpoints for webhook endpoints under `/api/businesses/:businessId/webhook-endpoints`.
 *
 * @remarks Every route requires a session and business membership (`AuthGuard` + `BusinessMemberGuard`); both `owner`
 * and `admin` manage endpoints. The signing secret is returned only by create and rotate-secret responses. Foreign or
 * malformed endpoint ids are reported as `404 WEBHOOK_ENDPOINT_NOT_FOUND`. See
 * {@link http://localhost:3002/docs/integrations/outgoing-webhooks#api | Outgoing webhook API}.
 */
@Controller('businesses/:businessId/webhook-endpoints')
@UseGuards(AuthGuard, BusinessMemberGuard)
export class WebhookEndpointsController {
  constructor(private readonly webhookEndpointsService: WebhookEndpointsService) {}

  /**
   * `GET /api/businesses/:businessId/webhook-endpoints` — lists endpoints without secrets.
   *
   * @param tenantScope - Tenant scope resolved by `BusinessMemberGuard`.
   * @returns Webhook endpoint entities ordered by creation instant descending.
   * @remarks See {@link http://localhost:3002/docs/integrations/outgoing-webhooks#api | Outgoing webhook API}.
   */
  @Get()
  listEndpoints(@CurrentTenant() tenantScope: TenantScope): Promise<WebhookEndpoint[]> {
    return this.webhookEndpointsService.listEndpoints(tenantScope);
  }

  /**
   * `POST /api/businesses/:businessId/webhook-endpoints` — creates an endpoint and returns its secret once.
   *
   * @param tenantScope - Tenant scope resolved by `BusinessMemberGuard`.
   * @param endpointInput - Body validated by `createWebhookEndpointSchema` `{ url, events, isActive? }`.
   * @returns Created endpoint with its signing `secret` (`201 Created`).
   * @remarks See {@link http://localhost:3002/docs/integrations/outgoing-webhooks#signature | Webhook signature}.
   */
  @Post()
  createEndpoint(
    @CurrentTenant() tenantScope: TenantScope,
    @Body({ schema: createWebhookEndpointSchema }) endpointInput: CreateWebhookEndpointInput,
  ): Promise<WebhookEndpointWithSecret> {
    return this.webhookEndpointsService.createEndpoint(tenantScope, endpointInput);
  }

  /**
   * `PATCH /api/businesses/:businessId/webhook-endpoints/:endpointId` — updates URL, events or activity.
   *
   * @param tenantScope - Tenant scope resolved by `BusinessMemberGuard`.
   * @param endpointId - Webhook endpoint id from the route.
   * @param endpointPatch - Body validated by `updateWebhookEndpointSchema`.
   * @returns Updated endpoint entity without the secret.
   * @throws {DomainError} `WEBHOOK_ENDPOINT_NOT_FOUND` (404) for a malformed or foreign id.
   * @remarks See {@link http://localhost:3002/docs/integrations/outgoing-webhooks#api | Outgoing webhook API}.
   */
  @Patch(':endpointId')
  updateEndpoint(
    @CurrentTenant() tenantScope: TenantScope,
    @Param('endpointId') endpointId: string,
    @Body({ schema: updateWebhookEndpointSchema }) endpointPatch: UpdateWebhookEndpointInput,
  ): Promise<WebhookEndpoint> {
    return this.webhookEndpointsService.updateEndpoint(tenantScope, endpointId, endpointPatch);
  }

  /**
   * `POST /api/businesses/:businessId/webhook-endpoints/:endpointId/rotate-secret` — rotates the signing secret.
   *
   * @param tenantScope - Tenant scope resolved by `BusinessMemberGuard`.
   * @param endpointId - Webhook endpoint id from the route.
   * @returns Endpoint entity with the new `secret` (`200 OK`); the new secret is shown only once.
   * @throws {DomainError} `WEBHOOK_ENDPOINT_NOT_FOUND` (404) for a malformed or foreign id.
   * @remarks See {@link http://localhost:3002/docs/integrations/outgoing-webhooks#api | Outgoing webhook API}.
   */
  @Post(':endpointId/rotate-secret')
  @HttpCode(HttpStatus.OK)
  rotateEndpointSecret(
    @CurrentTenant() tenantScope: TenantScope,
    @Param('endpointId') endpointId: string,
  ): Promise<WebhookEndpointWithSecret> {
    return this.webhookEndpointsService.rotateEndpointSecret(tenantScope, endpointId);
  }

  /**
   * `DELETE /api/businesses/:businessId/webhook-endpoints/:endpointId` — soft-deactivates the endpoint.
   *
   * @param tenantScope - Tenant scope resolved by `BusinessMemberGuard`.
   * @param endpointId - Webhook endpoint id from the route.
   * @returns `204 No Content`.
   * @throws {DomainError} `WEBHOOK_ENDPOINT_NOT_FOUND` (404) for a malformed or foreign id.
   * @remarks Sets `is_active = false` idempotently; the endpoint and its deliveries are kept. See {@link http://localhost:3002/docs/integrations/outgoing-webhooks#api | Outgoing webhook API}.
   */
  @Delete(':endpointId')
  @HttpCode(HttpStatus.NO_CONTENT)
  async deactivateEndpoint(
    @CurrentTenant() tenantScope: TenantScope,
    @Param('endpointId') endpointId: string,
  ): Promise<void> {
    await this.webhookEndpointsService.deactivateEndpoint(tenantScope, endpointId);
  }
}
