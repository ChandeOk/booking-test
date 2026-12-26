import { index, pgTable, text, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { createdAtColumn, primaryIdColumn, updatedAtColumn } from './columns';
import { businessMemberRoleEnum } from './enums';
import { users } from './users';

/**
 * Tenant root: a company that rents out halls. Every tenant-owned row carries `business_id`.
 *
 * @remarks `slug` is the unique public booking link segment (`/book/<slug>`). See {@link http://localhost:3002/docs/architecture/multi-tenancy | Multi-tenancy}.
 */
export const businesses = pgTable('businesses', {
  id: primaryIdColumn(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  timezone: text('timezone').notNull().default('Europe/Moscow'),
  ownerUserId: uuid('owner_user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'restrict' }),
  createdAt: createdAtColumn(),
  updatedAt: updatedAtColumn(),
});

/**
 * Row type of the `businesses` table.
 *
 * @remarks See {@link http://localhost:3002/docs/architecture/multi-tenancy | Multi-tenancy}.
 */
export type BusinessRow = typeof businesses.$inferSelect;

/**
 * Insert type of the `businesses` table.
 *
 * @remarks See {@link http://localhost:3002/docs/architecture/multi-tenancy | Multi-tenancy}.
 */
export type NewBusinessRow = typeof businesses.$inferInsert;

/**
 * Membership of a user in a business (`owner` or `admin`). Grants access to the tenant data.
 *
 * @remarks A business creation inserts the creator with role `owner`. See {@link http://localhost:3002/docs/architecture/multi-tenancy | Multi-tenancy}.
 */
export const businessMembers = pgTable(
  'business_members',
  {
    id: primaryIdColumn(),
    businessId: uuid('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: businessMemberRoleEnum('role').notNull().default('admin'),
    createdAt: createdAtColumn(),
    updatedAt: updatedAtColumn(),
  },
  (table) => [
    uniqueIndex('business_members_business_user_unique').on(table.businessId, table.userId),
    index('business_members_user_idx').on(table.userId),
  ],
);

/**
 * Row type of the `business_members` table.
 *
 * @remarks See {@link http://localhost:3002/docs/architecture/multi-tenancy | Multi-tenancy}.
 */
export type BusinessMemberRow = typeof businessMembers.$inferSelect;
