import { z } from 'zod';

/**
 * Role of a user inside a business.
 *
 * @remarks See {@link http://localhost:3002/docs/architecture/domain-model | Domain model}.
 */
export const businessMemberRoleSchema = z.enum(['owner', 'admin']);

/**
 * Role of a user inside a business.
 *
 * @remarks See {@link http://localhost:3002/docs/architecture/domain-model | Domain model}.
 */
export type BusinessMemberRole = z.infer<typeof businessMemberRoleSchema>;

/**
 * Lifecycle status of a booking. Only `confirmed` bookings occupy a time slot.
 *
 * @remarks See {@link http://localhost:3002/docs/features/booking-rules | Booking rules}.
 */
export const bookingStatusSchema = z.enum(['confirmed', 'completed', 'cancelled', 'no_show']);

/**
 * Lifecycle status of a booking.
 *
 * @remarks See {@link http://localhost:3002/docs/features/booking-rules | Booking rules}.
 */
export type BookingStatus = z.infer<typeof bookingStatusSchema>;

/**
 * Origin of a booking: created by an administrator, a client or an external system.
 *
 * @remarks See {@link http://localhost:3002/docs/architecture/domain-model | Domain model}.
 */
export const bookingSourceSchema = z.enum(['admin', 'public', 'external']);

/**
 * Origin of a booking.
 *
 * @remarks See {@link http://localhost:3002/docs/architecture/domain-model | Domain model}.
 */
export type BookingSource = z.infer<typeof bookingSourceSchema>;

/**
 * Audit event type recorded for every booking change.
 *
 * @remarks See {@link http://localhost:3002/docs/architecture/domain-model | Domain model}.
 */
export const bookingEventTypeSchema = z.enum(['created', 'updated', 'cancelled', 'status_changed']);

/**
 * Audit event type recorded for every booking change.
 *
 * @remarks See {@link http://localhost:3002/docs/architecture/domain-model | Domain model}.
 */
export type BookingEventType = z.infer<typeof bookingEventTypeSchema>;

/**
 * Who triggered a booking change.
 *
 * @remarks See {@link http://localhost:3002/docs/architecture/domain-model | Domain model}.
 */
export const actorTypeSchema = z.enum(['admin', 'client', 'system', 'external']);

/**
 * Who triggered a booking change.
 *
 * @remarks See {@link http://localhost:3002/docs/architecture/domain-model | Domain model}.
 */
export type ActorType = z.infer<typeof actorTypeSchema>;

/**
 * Promo code discount type: percentage of the base amount or a fixed amount in kopecks.
 *
 * @remarks See {@link http://localhost:3002/docs/features/promo-codes | Promo codes}.
 */
export const discountTypeSchema = z.enum(['percent', 'fixed']);

/**
 * Promo code discount type.
 *
 * @remarks See {@link http://localhost:3002/docs/features/promo-codes | Promo codes}.
 */
export type DiscountType = z.infer<typeof discountTypeSchema>;

/**
 * Outgoing webhook event types emitted by the booking module.
 *
 * @remarks See {@link http://localhost:3002/docs/integrations/outgoing-webhooks | Outgoing webhooks}.
 */
export const webhookEventTypeSchema = z.enum([
  'booking.created',
  'booking.updated',
  'booking.cancelled',
]);

/**
 * Outgoing webhook event type.
 *
 * @remarks See {@link http://localhost:3002/docs/integrations/outgoing-webhooks | Outgoing webhooks}.
 */
export type WebhookEventType = z.infer<typeof webhookEventTypeSchema>;

/**
 * Delivery status of an outgoing webhook.
 *
 * @remarks See {@link http://localhost:3002/docs/integrations/outgoing-webhooks | Outgoing webhooks}.
 */
export const webhookDeliveryStatusSchema = z.enum(['pending', 'delivered', 'failed']);

/**
 * Delivery status of an outgoing webhook.
 *
 * @remarks See {@link http://localhost:3002/docs/integrations/outgoing-webhooks | Outgoing webhooks}.
 */
export type WebhookDeliveryStatus = z.infer<typeof webhookDeliveryStatusSchema>;
