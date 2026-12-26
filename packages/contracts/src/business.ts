import { z } from 'zod';
import { isoDateTimeSchema, timezoneSchema, uuidSchema } from './common.js';
import { businessMemberRoleSchema } from './enums.js';

/**
 * Public business slug used in the booking link `/book/<slug>`.
 *
 * @remarks Lowercase latin letters, digits and single hyphens, 3–40 characters. See {@link http://localhost:3002/docs/features/businesses-and-halls | Businesses and halls}.
 */
export const businessSlugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3)
  .max(40)
  .regex(
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    'Slug may contain lowercase latin letters, digits and hyphens',
  );

/**
 * Request body of `POST /api/businesses`.
 *
 * @remarks See {@link http://localhost:3002/docs/features/businesses-and-halls | Businesses and halls}.
 */
export const createBusinessSchema = z.object({
  name: z.string().trim().min(1).max(120),
  slug: businessSlugSchema,
  timezone: timezoneSchema.default('Europe/Moscow'),
});

/**
 * Input of `POST /api/businesses`.
 *
 * @remarks See {@link http://localhost:3002/docs/features/businesses-and-halls | Businesses and halls}.
 */
export type CreateBusinessInput = z.infer<typeof createBusinessSchema>;

/**
 * Request body of `PATCH /api/businesses/:businessId`.
 *
 * @remarks See {@link http://localhost:3002/docs/features/businesses-and-halls | Businesses and halls}.
 */
export const updateBusinessSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  slug: businessSlugSchema.optional(),
  timezone: timezoneSchema.optional(),
});

/**
 * Input of `PATCH /api/businesses/:businessId`.
 *
 * @remarks See {@link http://localhost:3002/docs/features/businesses-and-halls | Businesses and halls}.
 */
export type UpdateBusinessInput = z.infer<typeof updateBusinessSchema>;

/**
 * Business entity as returned by the admin API.
 *
 * @remarks See {@link http://localhost:3002/docs/architecture/domain-model | Domain model}.
 */
export const businessSchema = z.object({
  id: uuidSchema,
  name: z.string(),
  slug: z.string(),
  timezone: z.string(),
  createdAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema,
});

/**
 * Business entity returned by the admin API.
 *
 * @remarks See {@link http://localhost:3002/docs/architecture/domain-model | Domain model}.
 */
export type Business = z.infer<typeof businessSchema>;

/**
 * Membership of the current user in a business.
 *
 * @remarks Returned by the auth endpoints (`verify`, `me`) and the business switcher. See {@link http://localhost:3002/docs/architecture/multi-tenancy | Multi-tenancy}.
 */
export const businessMembershipSchema = z.object({
  businessId: uuidSchema,
  businessName: z.string(),
  role: businessMemberRoleSchema,
});

/**
 * Membership of the current user in a business.
 *
 * @remarks See {@link http://localhost:3002/docs/architecture/multi-tenancy | Multi-tenancy}.
 */
export type BusinessMembership = z.infer<typeof businessMembershipSchema>;
