import { pgEnum } from 'drizzle-orm/pg-core';

/**
 * PostgreSQL enum of business member roles.
 *
 * @remarks Mirrors `businessMemberRoleSchema` in `@booking/contracts`. See {@link http://localhost:3002/docs/architecture/domain-model | Domain model}.
 */
export const businessMemberRoleEnum = pgEnum('business_member_role', ['owner', 'admin']);

/**
 * PostgreSQL enum of booking statuses.
 *
 * @remarks Only `confirmed` bookings occupy a time slot. See {@link http://localhost:3002/docs/features/booking-rules | Booking rules}.
 */
export const bookingStatusEnum = pgEnum('booking_status', [
  'confirmed',
  'completed',
  'cancelled',
  'no_show',
]);

/**
 * PostgreSQL enum of booking origins.
 *
 * @remarks See {@link http://localhost:3002/docs/architecture/domain-model | Domain model}.
 */
export const bookingSourceEnum = pgEnum('booking_source', ['admin', 'public', 'external']);

/**
 * PostgreSQL enum of booking audit event types.
 *
 * @remarks See {@link http://localhost:3002/docs/architecture/domain-model | Domain model}.
 */
export const bookingEventTypeEnum = pgEnum('booking_event_type', [
  'created',
  'updated',
  'cancelled',
  'status_changed',
]);

/**
 * PostgreSQL enum of booking change actors.
 *
 * @remarks See {@link http://localhost:3002/docs/architecture/domain-model | Domain model}.
 */
export const actorTypeEnum = pgEnum('actor_type', ['admin', 'client', 'system', 'external']);

/**
 * PostgreSQL enum of promo code discount types.
 *
 * @remarks See {@link http://localhost:3002/docs/features/promo-codes | Promo codes}.
 */
export const discountTypeEnum = pgEnum('discount_type', ['percent', 'fixed']);

/**
 * PostgreSQL enum of outgoing webhook event types.
 *
 * @remarks See {@link http://localhost:3002/docs/integrations/outgoing-webhooks | Outgoing webhooks}.
 */
export const webhookEventTypeEnum = pgEnum('webhook_event_type', [
  'booking.created',
  'booking.updated',
  'booking.cancelled',
]);

/**
 * PostgreSQL enum of webhook delivery statuses.
 *
 * @remarks See {@link http://localhost:3002/docs/integrations/outgoing-webhooks | Outgoing webhooks}.
 */
export const webhookDeliveryStatusEnum = pgEnum('webhook_delivery_status', [
  'pending',
  'delivered',
  'failed',
]);
