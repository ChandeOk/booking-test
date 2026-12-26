import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  pgTable,
  smallint,
  text,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { businesses } from './businesses';
import { createdAtColumn, primaryIdColumn, updatedAtColumn } from './columns';

/**
 * Hall (rentable room) owned by a business.
 *
 * @remarks Names are unique within a business; deletion is soft (`is_active = false`). See {@link http://localhost:3002/docs/features/businesses-and-halls | Businesses and halls}.
 */
export const halls = pgTable(
  'halls',
  {
    id: primaryIdColumn(),
    businessId: uuid('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    description: text('description'),
    capacity: integer('capacity'),
    sortOrder: integer('sort_order').notNull().default(0),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: createdAtColumn(),
    updatedAt: updatedAtColumn(),
  },
  (table) => [
    uniqueIndex('halls_business_name_unique').on(table.businessId, table.name),
    uniqueIndex('halls_business_lower_name_unique').on(table.businessId, sql`lower(${table.name})`),
    index('halls_business_idx').on(table.businessId),
    check('halls_capacity_check', sql`${table.capacity} is null or ${table.capacity} > 0`),
  ],
);

/**
 * Row type of the `halls` table.
 *
 * @remarks See {@link http://localhost:3002/docs/features/businesses-and-halls | Businesses and halls}.
 */
export type HallRow = typeof halls.$inferSelect;

/**
 * Insert type of the `halls` table.
 *
 * @remarks See {@link http://localhost:3002/docs/features/businesses-and-halls | Businesses and halls}.
 */
export type NewHallRow = typeof halls.$inferInsert;

/**
 * Working hours of a hall per weekday (ISO day of week: 1 = Monday … 7 = Sunday).
 *
 * @remarks Minutes are counted from midnight in the business IANA timezone. One interval per weekday. See {@link http://localhost:3002/docs/features/schedule | Schedule}.
 */
export const hallSchedules = pgTable(
  'hall_schedules',
  {
    id: primaryIdColumn(),
    hallId: uuid('hall_id')
      .notNull()
      .references(() => halls.id, { onDelete: 'cascade' }),
    dayOfWeek: smallint('day_of_week').notNull(),
    isWorking: boolean('is_working').notNull().default(true),
    opensAtMinute: integer('opens_at_minute').notNull().default(600),
    closesAtMinute: integer('closes_at_minute').notNull().default(1320),
    createdAt: createdAtColumn(),
    updatedAt: updatedAtColumn(),
  },
  (table) => [
    uniqueIndex('hall_schedules_hall_day_unique').on(table.hallId, table.dayOfWeek),
    check('hall_schedules_day_of_week_check', sql`${table.dayOfWeek} between 1 and 7`),
    check(
      'hall_schedules_time_range_check',
      sql`${table.opensAtMinute} >= 0 and ${table.closesAtMinute} <= 1440 and (not ${table.isWorking} or ${table.opensAtMinute} < ${table.closesAtMinute})`,
    ),
  ],
);

/**
 * Row type of the `hall_schedules` table.
 *
 * @remarks See {@link http://localhost:3002/docs/features/schedule | Schedule}.
 */
export type HallScheduleRow = typeof hallSchedules.$inferSelect;
