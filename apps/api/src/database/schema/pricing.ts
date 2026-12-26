import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  pgTable,
  smallint,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { businesses } from './businesses';
import { createdAtColumn, primaryIdColumn, updatedAtColumn } from './columns';
import { halls } from './halls';

/**
 * Pricing rule: hourly rate of a hall for a weekday, time-of-day window and duration tier.
 *
 * @remarks `day_of_week = null` means any day; `duration_from_minutes` is the minimum total booking duration. The fallback rule is marked with `is_fallback = true`, created as «all days, 00:00–24:00, threshold 0», can be edited and cannot be deleted; a partial unique index allows one fallback rule per hall. See {@link http://localhost:3002/docs/features/pricing | Pricing}.
 */
export const pricingRules = pgTable(
  'pricing_rules',
  {
    id: primaryIdColumn(),
    businessId: uuid('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    hallId: uuid('hall_id')
      .notNull()
      .references(() => halls.id, { onDelete: 'cascade' }),
    dayOfWeek: smallint('day_of_week'),
    startsAtMinute: integer('starts_at_minute').notNull(),
    endsAtMinute: integer('ends_at_minute').notNull(),
    durationFromMinutes: integer('duration_from_minutes').notNull().default(0),
    pricePerHour: integer('price_per_hour').notNull(),
    isFallback: boolean('is_fallback').notNull().default(false),
    createdAt: createdAtColumn(),
    updatedAt: updatedAtColumn(),
  },
  (table) => [
    index('pricing_rules_hall_idx').on(table.hallId),
    index('pricing_rules_business_idx').on(table.businessId),
    uniqueIndex('pricing_rules_hall_fallback_unique')
      .on(table.hallId)
      .where(sql`${table.isFallback} = true`),
    check(
      'pricing_rules_day_of_week_check',
      sql`${table.dayOfWeek} is null or ${table.dayOfWeek} between 1 and 7`,
    ),
    check(
      'pricing_rules_time_range_check',
      sql`${table.startsAtMinute} >= 0 and ${table.endsAtMinute} <= 1440 and ${table.startsAtMinute} < ${table.endsAtMinute}`,
    ),
    check('pricing_rules_duration_check', sql`${table.durationFromMinutes} between 0 and 1440`),
    check('pricing_rules_price_check', sql`${table.pricePerHour} >= 0`),
  ],
);

/**
 * Row type of the `pricing_rules` table.
 *
 * @remarks See {@link http://localhost:3002/docs/features/pricing | Pricing}.
 */
export type PricingRuleRow = typeof pricingRules.$inferSelect;
