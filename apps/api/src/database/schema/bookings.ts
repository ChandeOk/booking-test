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
import {
  actorTypeEnum,
  bookingEventTypeEnum,
  bookingSourceEnum,
  bookingStatusEnum,
  discountTypeEnum,
} from './enums';
import { halls } from './halls';
import { users } from './users';

/**
 * Promo code of a business: percentage or fixed discount with optional validity window and usage limit.
 *
 * @remarks One promo code can be applied to a booking; usage is tracked in `used_count` and `promo_redemptions`. See {@link http://localhost:3002/docs/features/promo-codes | Promo codes}.
 */
export const promoCodes = pgTable(
  'promo_codes',
  {
    id: primaryIdColumn(),
    businessId: uuid('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    code: text('code').notNull(),
    discountType: discountTypeEnum('discount_type').notNull(),
    discountValue: integer('discount_value').notNull(),
    validFrom: timestamp('valid_from', { withTimezone: true, mode: 'date' }),
    validTo: timestamp('valid_to', { withTimezone: true, mode: 'date' }),
    maxUses: integer('max_uses'),
    usedCount: integer('used_count').notNull().default(0),
    minBookingAmount: integer('min_booking_amount'),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: createdAtColumn(),
    updatedAt: updatedAtColumn(),
  },
  (table) => [
    uniqueIndex('promo_codes_business_code_unique').on(table.businessId, table.code),
    check(
      'promo_codes_discount_value_check',
      sql`${table.discountValue} > 0 and (${table.discountType} <> 'percent' or ${table.discountValue} <= 100)`,
    ),
    check(
      'promo_codes_usage_check',
      sql`${table.usedCount} >= 0 and (${table.maxUses} is null or ${table.maxUses} > 0)`,
    ),
    check(
      'promo_codes_min_amount_check',
      sql`${table.minBookingAmount} is null or ${table.minBookingAmount} >= 0`,
    ),
    check(
      'promo_codes_validity_check',
      sql`${table.validFrom} is null or ${table.validTo} is null or ${table.validFrom} < ${table.validTo}`,
    ),
  ],
);

/**
 * Row type of the `promo_codes` table.
 *
 * @remarks See {@link http://localhost:3002/docs/features/promo-codes | Promo codes}.
 */
export type PromoCodeRow = typeof promoCodes.$inferSelect;

/**
 * Booking of a hall for a half-open interval `[starts_at, ends_at)`.
 *
 * @remarks Database integrity: rows with `status = 'confirmed'` are protected from overlaps per hall by the `bookings_hall_no_overlap` exclusion constraint. See {@link http://localhost:3002/docs/features/booking-rules | Booking rules}.
 */
export const bookings = pgTable(
  'bookings',
  {
    id: primaryIdColumn(),
    businessId: uuid('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    hallId: uuid('hall_id')
      .notNull()
      .references(() => halls.id, { onDelete: 'restrict' }),
    clientUserId: uuid('client_user_id').references(() => users.id, { onDelete: 'set null' }),
    clientName: text('client_name').notNull(),
    clientPhone: text('client_phone').notNull(),
    createdByUserId: uuid('created_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    startsAt: timestamp('starts_at', { withTimezone: true, mode: 'date' }).notNull(),
    endsAt: timestamp('ends_at', { withTimezone: true, mode: 'date' }).notNull(),
    status: bookingStatusEnum('status').notNull().default('confirmed'),
    source: bookingSourceEnum('source').notNull(),
    baseAmount: integer('base_amount').notNull(),
    discountAmount: integer('discount_amount').notNull().default(0),
    totalAmount: integer('total_amount').notNull(),
    promoCodeId: uuid('promo_code_id').references(() => promoCodes.id, {
      onDelete: 'set null',
    }),
    version: integer('version').notNull().default(1),
    cancelledAt: timestamp('cancelled_at', { withTimezone: true, mode: 'date' }),
    createdAt: createdAtColumn(),
    updatedAt: updatedAtColumn(),
  },
  (table) => [
    index('bookings_hall_starts_at_idx').on(table.hallId, table.startsAt),
    index('bookings_business_starts_at_idx').on(table.businessId, table.startsAt),
    index('bookings_client_user_starts_at_idx').on(table.clientUserId, table.startsAt),
    check('bookings_time_range_check', sql`${table.startsAt} < ${table.endsAt}`),
    check(
      'bookings_amounts_check',
      sql`${table.baseAmount} >= 0 and ${table.discountAmount} >= 0 and ${table.totalAmount} >= 0 and ${table.totalAmount} = ${table.baseAmount} - ${table.discountAmount}`,
    ),
  ],
);

/**
 * Row type of the `bookings` table.
 *
 * @remarks See {@link http://localhost:3002/docs/features/booking-rules | Booking rules}.
 */
export type BookingRow = typeof bookings.$inferSelect;

/**
 * Insert type of the `bookings` table.
 *
 * @remarks See {@link http://localhost:3002/docs/features/booking-rules | Booking rules}.
 */
export type NewBookingRow = typeof bookings.$inferInsert;

/**
 * Audit trail of booking changes (created, updated, cancelled, status changed).
 *
 * @remarks Written in the same transaction as the booking change and used by integrations and debugging. See {@link http://localhost:3002/docs/architecture/domain-model | Domain model}.
 */
export const bookingEvents = pgTable(
  'booking_events',
  {
    id: primaryIdColumn(),
    businessId: uuid('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    bookingId: uuid('booking_id')
      .notNull()
      .references(() => bookings.id, { onDelete: 'cascade' }),
    type: bookingEventTypeEnum('type').notNull(),
    actorType: actorTypeEnum('actor_type').notNull(),
    actorUserId: uuid('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
    payload: jsonb('payload').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: createdAtColumn(),
  },
  (table) => [
    index('booking_events_booking_created_idx').on(table.bookingId, table.createdAt),
    index('booking_events_business_created_idx').on(table.businessId, table.createdAt),
  ],
);

/**
 * Row type of the `booking_events` table.
 *
 * @remarks See {@link http://localhost:3002/docs/architecture/domain-model | Domain model}.
 */
export type BookingEventRow = typeof bookingEvents.$inferSelect;

/**
 * Link between a booking and the promo code applied to it.
 *
 * @remarks `released_at` is set when the booking is cancelled and the promo usage is returned. See {@link http://localhost:3002/docs/features/promo-codes | Promo codes}.
 */
export const promoRedemptions = pgTable(
  'promo_redemptions',
  {
    id: primaryIdColumn(),
    promoCodeId: uuid('promo_code_id')
      .notNull()
      .references(() => promoCodes.id, { onDelete: 'cascade' }),
    bookingId: uuid('booking_id')
      .notNull()
      .references(() => bookings.id, { onDelete: 'cascade' }),
    clientUserId: uuid('client_user_id').references(() => users.id, { onDelete: 'set null' }),
    discountAmount: integer('discount_amount').notNull(),
    createdAt: createdAtColumn(),
    releasedAt: timestamp('released_at', { withTimezone: true, mode: 'date' }),
  },
  (table) => [
    uniqueIndex('promo_redemptions_booking_unique').on(table.bookingId),
    index('promo_redemptions_promo_code_idx').on(table.promoCodeId),
    check('promo_redemptions_amount_check', sql`${table.discountAmount} >= 0`),
  ],
);

/**
 * Row type of the `promo_redemptions` table.
 *
 * @remarks See {@link http://localhost:3002/docs/features/promo-codes | Promo codes}.
 */
export type PromoRedemptionRow = typeof promoRedemptions.$inferSelect;
