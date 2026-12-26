import { index, integer, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import { createdAtColumn, primaryIdColumn, updatedAtColumn } from './columns';

/**
 * Platform users identified by a normalized phone number (`+7XXXXXXXXXX`).
 *
 * @remarks Users are global (not tenant-scoped); access to a business is granted through `business_members`. See {@link http://localhost:3002/docs/architecture/domain-model | Domain model}.
 */
export const users = pgTable('users', {
  id: primaryIdColumn(),
  phone: text('phone').notNull().unique(),
  name: text('name'),
  createdAt: createdAtColumn(),
  updatedAt: updatedAtColumn(),
});

/**
 * Row type of the `users` table.
 *
 * @remarks See {@link http://localhost:3002/docs/architecture/domain-model | Domain model}.
 */
export type UserRow = typeof users.$inferSelect;

/**
 * Insert type of the `users` table.
 *
 * @remarks See {@link http://localhost:3002/docs/architecture/domain-model | Domain model}.
 */
export type NewUserRow = typeof users.$inferInsert;

/**
 * One-time password challenges issued by `POST /api/auth/otp/request`.
 *
 * @remarks The code itself is stored hashed; TTL, attempt limit and single use are enforced by the auth module. See {@link http://localhost:3002/docs/features/auth | Authentication}.
 */
export const otpChallenges = pgTable(
  'otp_challenges',
  {
    id: primaryIdColumn(),
    phone: text('phone').notNull(),
    codeHash: text('code_hash').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true, mode: 'date' }).notNull(),
    attempts: integer('attempts').notNull().default(0),
    consumedAt: timestamp('consumed_at', { withTimezone: true, mode: 'date' }),
    createdAt: createdAtColumn(),
  },
  (table) => [index('otp_challenges_phone_created_at_idx').on(table.phone, table.createdAt)],
);

/**
 * Row type of the `otp_challenges` table.
 *
 * @remarks See {@link http://localhost:3002/docs/features/auth | Authentication}.
 */
export type OtpChallengeRow = typeof otpChallenges.$inferSelect;
