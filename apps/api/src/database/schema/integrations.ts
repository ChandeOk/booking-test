import type { WebhookEventType } from '@booking/contracts';
import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { businesses } from './businesses';
import { createdAtColumn, primaryIdColumn, updatedAtColumn } from './columns';
import { webhookDeliveryStatusEnum, webhookEventTypeEnum } from './enums';

/**
 * Webhook endpoint registered by a business.
 *
 * @remarks `secret` signs outgoing deliveries with HMAC-SHA256 and is shown once on creation/rotation. See {@link http://localhost:3002/docs/integrations/outgoing-webhooks | Outgoing webhooks}.
 */
export const webhookEndpoints = pgTable(
  'webhook_endpoints',
  {
    id: primaryIdColumn(),
    businessId: uuid('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    url: text('url').notNull(),
    secret: text('secret').notNull(),
    events: jsonb('events').$type<WebhookEventType[]>().notNull().default(sql`'[]'::jsonb`),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: createdAtColumn(),
    updatedAt: updatedAtColumn(),
  },
  (table) => [index('webhook_endpoints_business_idx').on(table.businessId)],
);

/**
 * Row type of the `webhook_endpoints` table.
 *
 * @remarks See {@link http://localhost:3002/docs/integrations/outgoing-webhooks | Outgoing webhooks}.
 */
export type WebhookEndpointRow = typeof webhookEndpoints.$inferSelect;

/**
 * Transactional outbox / delivery log of outgoing webhook events.
 *
 * @remarks Rows are inserted in the same transaction as the booking change and delivered by the worker with retries. See {@link http://localhost:3002/docs/integrations/outgoing-webhooks | Outgoing webhooks}.
 */
export const webhookDeliveries = pgTable(
  'webhook_deliveries',
  {
    id: primaryIdColumn(),
    endpointId: uuid('endpoint_id')
      .notNull()
      .references(() => webhookEndpoints.id, { onDelete: 'cascade' }),
    businessId: uuid('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    eventId: uuid('event_id').notNull().unique(),
    eventType: webhookEventTypeEnum('event_type').notNull(),
    payload: jsonb('payload').$type<Record<string, unknown>>().notNull(),
    status: webhookDeliveryStatusEnum('status').notNull().default('pending'),
    attempts: integer('attempts').notNull().default(0),
    nextAttemptAt: timestamp('next_attempt_at', { withTimezone: true, mode: 'date' })
      .notNull()
      .defaultNow(),
    lastResponseStatus: integer('last_response_status'),
    lastError: text('last_error'),
    deliveredAt: timestamp('delivered_at', { withTimezone: true, mode: 'date' }),
    createdAt: createdAtColumn(),
    updatedAt: updatedAtColumn(),
  },
  (table) => [
    index('webhook_deliveries_status_next_attempt_idx').on(table.status, table.nextAttemptAt),
    index('webhook_deliveries_business_created_idx').on(table.businessId, table.createdAt),
    index('webhook_deliveries_endpoint_idx').on(table.endpointId),
    check('webhook_deliveries_attempts_check', sql`${table.attempts} >= 0`),
  ],
);

/**
 * Row type of the `webhook_deliveries` table.
 *
 * @remarks See {@link http://localhost:3002/docs/integrations/outgoing-webhooks | Outgoing webhooks}.
 */
export type WebhookDeliveryRow = typeof webhookDeliveries.$inferSelect;

/**
 * API key that authenticates incoming integration requests (`X-Api-Key`).
 *
 * @remarks Only the hash and display prefix are stored; the plain secret is shown once. See {@link http://localhost:3002/docs/integrations/incoming-api | Incoming API}.
 */
export const apiKeys = pgTable(
  'api_keys',
  {
    id: primaryIdColumn(),
    businessId: uuid('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    keyPrefix: text('key_prefix').notNull(),
    keyHash: text('key_hash').notNull().unique(),
    lastUsedAt: timestamp('last_used_at', { withTimezone: true, mode: 'date' }),
    revokedAt: timestamp('revoked_at', { withTimezone: true, mode: 'date' }),
    createdAt: createdAtColumn(),
  },
  (table) => [index('api_keys_business_idx').on(table.businessId)],
);

/**
 * Row type of the `api_keys` table.
 *
 * @remarks See {@link http://localhost:3002/docs/integrations/incoming-api | Incoming API}.
 */
export type ApiKeyRow = typeof apiKeys.$inferSelect;

/**
 * Stored responses of idempotent incoming integration requests.
 *
 * @remarks Unique per `(business_id, key)`; a replay with the same request hash returns the stored response. See {@link http://localhost:3002/docs/integrations/incoming-api#idempotency | Idempotency}.
 */
export const idempotencyKeys = pgTable(
  'idempotency_keys',
  {
    id: primaryIdColumn(),
    businessId: uuid('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    key: text('key').notNull(),
    requestHash: text('request_hash').notNull(),
    responseStatus: integer('response_status').notNull(),
    responseBody: jsonb('response_body').$type<Record<string, unknown>>().notNull(),
    createdAt: createdAtColumn(),
  },
  (table) => [uniqueIndex('idempotency_keys_business_key_unique').on(table.businessId, table.key)],
);

/**
 * Row type of the `idempotency_keys` table.
 *
 * @remarks See {@link http://localhost:3002/docs/integrations/incoming-api#idempotency | Idempotency}.
 */
export type IdempotencyKeyRow = typeof idempotencyKeys.$inferSelect;
