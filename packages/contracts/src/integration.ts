import { z } from 'zod';
import { bookingSchema } from './booking.js';
import { isoDateTimeSchema, uuidSchema } from './common.js';
import { webhookDeliveryStatusSchema, webhookEventTypeSchema } from './enums.js';

/**
 * Request body of `POST /api/businesses/:businessId/webhook-endpoints`.
 *
 * @remarks See {@link http://localhost:3002/docs/integrations/outgoing-webhooks | Outgoing webhooks}.
 */
export const createWebhookEndpointSchema = z.object({
  url: z.url(),
  events: z
    .array(webhookEventTypeSchema)
    .min(1)
    .max(3)
    .refine((events) => new Set(events).size === events.length, {
      message: 'Events must not contain duplicates',
    }),
  isActive: z.boolean().optional(),
});

/**
 * Input of `POST /api/businesses/:businessId/webhook-endpoints`.
 *
 * @remarks See {@link http://localhost:3002/docs/integrations/outgoing-webhooks | Outgoing webhooks}.
 */
export type CreateWebhookEndpointInput = z.infer<typeof createWebhookEndpointSchema>;

/**
 * Request body of `PATCH /api/businesses/:businessId/webhook-endpoints/:endpointId`.
 *
 * @remarks See {@link http://localhost:3002/docs/integrations/outgoing-webhooks | Outgoing webhooks}.
 */
export const updateWebhookEndpointSchema = z.object({
  url: z.url().optional(),
  events: z
    .array(webhookEventTypeSchema)
    .min(1)
    .max(3)
    .refine((events) => new Set(events).size === events.length, {
      message: 'Events must not contain duplicates',
    })
    .optional(),
  isActive: z.boolean().optional(),
});

/**
 * Input of `PATCH /api/businesses/:businessId/webhook-endpoints/:endpointId`.
 *
 * @remarks See {@link http://localhost:3002/docs/integrations/outgoing-webhooks | Outgoing webhooks}.
 */
export type UpdateWebhookEndpointInput = z.infer<typeof updateWebhookEndpointSchema>;

/**
 * Registered webhook endpoint without its signing secret.
 *
 * @remarks See {@link http://localhost:3002/docs/integrations/outgoing-webhooks | Outgoing webhooks}.
 */
export const webhookEndpointSchema = z.object({
  id: uuidSchema,
  businessId: uuidSchema,
  url: z.string(),
  events: z.array(webhookEventTypeSchema),
  isActive: z.boolean(),
  createdAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema,
});

/**
 * Registered webhook endpoint without its signing secret.
 *
 * @remarks See {@link http://localhost:3002/docs/integrations/outgoing-webhooks | Outgoing webhooks}.
 */
export type WebhookEndpoint = z.infer<typeof webhookEndpointSchema>;

/**
 * Webhook endpoint returned once with its signing secret on creation or rotation.
 *
 * @remarks See {@link http://localhost:3002/docs/integrations/outgoing-webhooks | Outgoing webhooks}.
 */
export const webhookEndpointWithSecretSchema = webhookEndpointSchema.extend({
  secret: z.string(),
});

/**
 * Webhook endpoint with its signing secret.
 *
 * @remarks See {@link http://localhost:3002/docs/integrations/outgoing-webhooks | Outgoing webhooks}.
 */
export type WebhookEndpointWithSecret = z.infer<typeof webhookEndpointWithSecretSchema>;

/**
 * Webhook delivery log entry.
 *
 * @remarks See {@link http://localhost:3002/docs/integrations/outgoing-webhooks | Outgoing webhooks}.
 */
export const webhookDeliverySchema = z.object({
  id: uuidSchema,
  endpointId: uuidSchema,
  businessId: uuidSchema,
  eventId: uuidSchema,
  eventType: webhookEventTypeSchema,
  payload: z.unknown(),
  status: webhookDeliveryStatusSchema,
  attempts: z.number().int().min(0),
  nextAttemptAt: isoDateTimeSchema,
  lastResponseStatus: z.number().int().nullable(),
  lastError: z.string().nullable(),
  deliveredAt: isoDateTimeSchema.nullable(),
  createdAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema,
});

/**
 * Webhook delivery log entry.
 *
 * @remarks See {@link http://localhost:3002/docs/integrations/outgoing-webhooks | Outgoing webhooks}.
 */
export type WebhookDelivery = z.infer<typeof webhookDeliverySchema>;

/**
 * Query parameters of `GET /api/businesses/:businessId/webhook-deliveries`.
 *
 * @remarks Both filters are optional; unknown values fail validation with `400 VALIDATION_FAILED`. See {@link http://localhost:3002/docs/integrations/outgoing-webhooks#api | Outgoing webhook API}.
 */
export const webhookDeliveriesQuerySchema = z.object({
  status: webhookDeliveryStatusSchema.optional(),
  eventType: webhookEventTypeSchema.optional(),
});

/**
 * Query parameters of `GET /api/businesses/:businessId/webhook-deliveries`.
 *
 * @remarks See {@link http://localhost:3002/docs/integrations/outgoing-webhooks#api | Outgoing webhook API}.
 */
export type WebhookDeliveriesQuery = z.infer<typeof webhookDeliveriesQuerySchema>;

/**
 * `Idempotency-Key` header of incoming integration mutations.
 *
 * @remarks Required for `PATCH /api/integrations/v1/bookings/:bookingId/status` and `POST /api/integrations/v1/bookings/:bookingId/cancel`; 1–128 characters after trimming. See {@link http://localhost:3002/docs/integrations/incoming-api#idempotency | Incoming API idempotency}.
 */
export const idempotencyKeySchema = z.string().trim().min(1).max(128);

/**
 * `Idempotency-Key` header value.
 *
 * @remarks See {@link http://localhost:3002/docs/integrations/incoming-api#idempotency | Incoming API idempotency}.
 */
export type IdempotencyKey = z.infer<typeof idempotencyKeySchema>;

/**
 * Request body of `POST /api/businesses/:businessId/api-keys`.
 *
 * @remarks See {@link http://localhost:3002/docs/integrations/incoming-api | Incoming API}.
 */
export const createApiKeySchema = z.object({
  name: z.string().trim().min(1).max(80),
});

/**
 * Input of `POST /api/businesses/:businessId/api-keys`.
 *
 * @remarks See {@link http://localhost:3002/docs/integrations/incoming-api | Incoming API}.
 */
export type CreateApiKeyInput = z.infer<typeof createApiKeySchema>;

/**
 * API key metadata (the secret is shown only once).
 *
 * @remarks See {@link http://localhost:3002/docs/integrations/incoming-api | Incoming API}.
 */
export const apiKeySchema = z.object({
  id: uuidSchema,
  businessId: uuidSchema,
  name: z.string(),
  keyPrefix: z.string(),
  lastUsedAt: isoDateTimeSchema.nullable(),
  revokedAt: isoDateTimeSchema.nullable(),
  createdAt: isoDateTimeSchema,
});

/**
 * API key metadata.
 *
 * @remarks See {@link http://localhost:3002/docs/integrations/incoming-api | Incoming API}.
 */
export type ApiKey = z.infer<typeof apiKeySchema>;

/**
 * Response body of `POST /api/businesses/:businessId/api-keys` with the plain secret shown once.
 *
 * @remarks See {@link http://localhost:3002/docs/integrations/incoming-api | Incoming API}.
 */
export const apiKeyWithSecretSchema = z.object({
  apiKey: apiKeySchema,
  secret: z.string(),
});

/**
 * API key with its plain secret.
 *
 * @remarks See {@link http://localhost:3002/docs/integrations/incoming-api | Incoming API}.
 */
export type ApiKeyWithSecret = z.infer<typeof apiKeyWithSecretSchema>;

/**
 * Request body of `PATCH /api/integrations/v1/bookings/:bookingId/status`.
 *
 * @remarks External systems may only complete a booking or mark it as a no-show. See {@link http://localhost:3002/docs/integrations/incoming-api | Incoming API}.
 */
export const incomingBookingStatusUpdateSchema = z.object({
  status: z.enum(['completed', 'no_show']),
});

/**
 * Input of `PATCH /api/integrations/v1/bookings/:bookingId/status`.
 *
 * @remarks See {@link http://localhost:3002/docs/integrations/incoming-api | Incoming API}.
 */
export type IncomingBookingStatusUpdate = z.infer<typeof incomingBookingStatusUpdateSchema>;

/**
 * Request body of `POST /api/integrations/v1/bookings/:bookingId/cancel`.
 *
 * @remarks See {@link http://localhost:3002/docs/integrations/incoming-api | Incoming API}.
 */
export const incomingBookingCancelSchema = z.object({
  reason: z.string().trim().max(500).optional(),
});

/**
 * Input of `POST /api/integrations/v1/bookings/:bookingId/cancel`.
 *
 * @remarks See {@link http://localhost:3002/docs/integrations/incoming-api | Incoming API}.
 */
export type IncomingBookingCancel = z.infer<typeof incomingBookingCancelSchema>;

/**
 * Response body of incoming booking mutation endpoints.
 *
 * @remarks `changed = false` means the booking already had the target state (idempotent no-op). See {@link http://localhost:3002/docs/integrations/incoming-api | Incoming API}.
 */
export const incomingMutationResponseSchema = z.object({
  booking: bookingSchema,
  changed: z.boolean(),
});

/**
 * Response body of incoming booking mutation endpoints.
 *
 * @remarks See {@link http://localhost:3002/docs/integrations/incoming-api | Incoming API}.
 */
export type IncomingMutationResponse = z.infer<typeof incomingMutationResponseSchema>;

/**
 * Outgoing webhook event envelope.
 *
 * @remarks Signed with HMAC-SHA256 over `timestamp + "." + rawBody`. See {@link http://localhost:3002/docs/integrations/outgoing-webhooks | Outgoing webhooks}.
 */
export const bookingWebhookEventSchema = z.object({
  id: uuidSchema,
  type: webhookEventTypeSchema,
  occurredAt: isoDateTimeSchema,
  businessId: uuidSchema,
  data: z.object({
    booking: bookingSchema,
  }),
});

/**
 * Outgoing webhook event envelope.
 *
 * @remarks See {@link http://localhost:3002/docs/integrations/outgoing-webhooks | Outgoing webhooks}.
 */
export type BookingWebhookEvent = z.infer<typeof bookingWebhookEventSchema>;
