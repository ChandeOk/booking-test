import type { WebhookEventType } from '@booking/contracts';
import { Injectable } from '@nestjs/common';
import { and, asc, desc, eq } from 'drizzle-orm';
import { DatabaseService } from '../../database/database.service';
import { type WebhookEndpointRow, webhookEndpoints } from '../../database/schema';

/**
 * Insert values of a webhook endpoint row.
 *
 * @remarks `secret` is stored in plain form because the worker must sign deliveries with it; it is never returned by the list/update API. See {@link http://localhost:3002/docs/integrations/outgoing-webhooks#api | Outgoing webhook API}.
 */
export interface CreateWebhookEndpointRowInput {
  readonly businessId: string;
  readonly url: string;
  readonly secret: string;
  readonly events: WebhookEventType[];
  readonly isActive: boolean;
}

/**
 * Partial update values of a webhook endpoint row.
 *
 * @remarks Omitted fields keep their stored values; `secret` is set only on creation and rotation. See {@link http://localhost:3002/docs/integrations/outgoing-webhooks#api | Outgoing webhook API}.
 */
export interface UpdateWebhookEndpointRowValues {
  readonly url?: string;
  readonly events?: WebhookEventType[];
  readonly isActive?: boolean;
  readonly secret?: string;
}

/**
 * Tenant-scoped repository of webhook endpoints.
 *
 * @remarks Every query filters by `business_id`; `DELETE` is a soft deactivation (`is_active = false`). See {@link http://localhost:3002/docs/integrations/outgoing-webhooks | Outgoing webhooks}.
 */
@Injectable()
export class WebhookEndpointsRepository {
  constructor(private readonly databaseService: DatabaseService) {}

  /**
   * Lists webhook endpoints of the business.
   *
   * @param businessId - Business id from the tenant scope.
   * @returns Endpoint rows ordered by creation instant descending, then by id.
   * @remarks See {@link http://localhost:3002/docs/integrations/outgoing-webhooks#api | Outgoing webhook API}.
   */
  async listByBusiness(businessId: string): Promise<WebhookEndpointRow[]> {
    return this.databaseService.db
      .select()
      .from(webhookEndpoints)
      .where(eq(webhookEndpoints.businessId, businessId))
      .orderBy(desc(webhookEndpoints.createdAt), asc(webhookEndpoints.id));
  }

  /**
   * Finds a webhook endpoint of the business by id.
   *
   * @param businessId - Business id from the tenant scope.
   * @param endpointId - Webhook endpoint id.
   * @returns Endpoint row or `undefined` when the endpoint does not exist in this business.
   * @remarks See {@link http://localhost:3002/docs/integrations/outgoing-webhooks#api | Outgoing webhook API}.
   */
  async findById(businessId: string, endpointId: string): Promise<WebhookEndpointRow | undefined> {
    const endpointRows = await this.databaseService.db
      .select()
      .from(webhookEndpoints)
      .where(and(eq(webhookEndpoints.businessId, businessId), eq(webhookEndpoints.id, endpointId)))
      .limit(1);

    return endpointRows[0];
  }

  /**
   * Inserts a webhook endpoint with a generated signing secret.
   *
   * @param endpointInput - Business id, URL, secret, subscribed events and activity flag.
   * @returns Inserted endpoint row.
   * @remarks See {@link http://localhost:3002/docs/integrations/outgoing-webhooks#api | Outgoing webhook API}.
   */
  async create(endpointInput: CreateWebhookEndpointRowInput): Promise<WebhookEndpointRow> {
    const insertedRows = await this.databaseService.db
      .insert(webhookEndpoints)
      .values({
        businessId: endpointInput.businessId,
        url: endpointInput.url,
        secret: endpointInput.secret,
        events: endpointInput.events,
        isActive: endpointInput.isActive,
      })
      .returning();

    const createdEndpoint = insertedRows[0];
    if (createdEndpoint === undefined) {
      throw new Error('Failed to create webhook endpoint');
    }
    return createdEndpoint;
  }

  /**
   * Updates provided fields of a webhook endpoint of the business.
   *
   * @param businessId - Business id from the tenant scope.
   * @param endpointId - Webhook endpoint id.
   * @param endpointValues - Fields to change; omitted fields keep their stored values.
   * @returns Updated endpoint row or `undefined` when the endpoint does not exist in this business.
   * @remarks See {@link http://localhost:3002/docs/integrations/outgoing-webhooks#api | Outgoing webhook API}.
   */
  async updateById(
    businessId: string,
    endpointId: string,
    endpointValues: UpdateWebhookEndpointRowValues,
  ): Promise<WebhookEndpointRow | undefined> {
    const patchValues: Partial<typeof webhookEndpoints.$inferInsert> = {
      updatedAt: new Date(),
    };
    if (endpointValues.url !== undefined) {
      patchValues.url = endpointValues.url;
    }
    if (endpointValues.events !== undefined) {
      patchValues.events = endpointValues.events;
    }
    if (endpointValues.isActive !== undefined) {
      patchValues.isActive = endpointValues.isActive;
    }
    if (endpointValues.secret !== undefined) {
      patchValues.secret = endpointValues.secret;
    }

    const updatedRows = await this.databaseService.db
      .update(webhookEndpoints)
      .set(patchValues)
      .where(and(eq(webhookEndpoints.businessId, businessId), eq(webhookEndpoints.id, endpointId)))
      .returning();

    return updatedRows[0];
  }
}
