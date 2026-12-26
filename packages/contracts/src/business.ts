import { z } from 'zod';
import { isoDateTimeSchema, timezoneSchema, uuidSchema } from './common.js';
import { businessMemberRoleSchema } from './enums.js';
import { businessSlugSchema } from './slug.js';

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

/**
 * Business together with the role of the current user, returned by `GET /api/businesses/mine`.
 *
 * @remarks Used by the admin business switcher and the business list. See {@link http://localhost:3002/docs/features/businesses-and-halls#api | Businesses and halls API}.
 */
export const memberBusinessSchema = businessSchema.extend({
  role: businessMemberRoleSchema,
});

/**
 * Business with the current user's role.
 *
 * @remarks See {@link http://localhost:3002/docs/features/businesses-and-halls#api | Businesses and halls API}.
 */
export type MemberBusiness = z.infer<typeof memberBusinessSchema>;

/**
 * Response body of `GET /api/businesses/mine`: businesses available to the current user.
 *
 * @remarks See {@link http://localhost:3002/docs/features/businesses-and-halls#api | Businesses and halls API}.
 */
export const myBusinessesResponseSchema = z.array(memberBusinessSchema);

/**
 * Query parameters of `GET /api/businesses/slug-available`.
 *
 * @remarks `excludeBusinessId` lets the settings form check its own current slug. See {@link http://localhost:3002/docs/features/businesses-and-halls#slug | Business slug}.
 */
export const slugAvailabilityQuerySchema = z.object({
  slug: businessSlugSchema,
  excludeBusinessId: uuidSchema.optional(),
});

/**
 * Query parameters of the slug availability endpoint.
 *
 * @remarks See {@link http://localhost:3002/docs/features/businesses-and-halls#slug | Business slug}.
 */
export type SlugAvailabilityQuery = z.infer<typeof slugAvailabilityQuerySchema>;

/**
 * Response body of `GET /api/businesses/slug-available`.
 *
 * @remarks See {@link http://localhost:3002/docs/features/businesses-and-halls#slug | Business slug}.
 */
export const slugAvailabilityResponseSchema = z.object({
  slug: z.string(),
  available: z.boolean(),
});

/**
 * Response body of the slug availability endpoint.
 *
 * @remarks See {@link http://localhost:3002/docs/features/businesses-and-halls#slug | Business slug}.
 */
export type SlugAvailabilityResponse = z.infer<typeof slugAvailabilityResponseSchema>;
