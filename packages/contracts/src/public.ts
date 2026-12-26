import { z } from 'zod';
import { minorUnitsSchema } from './common.js';
import { hallScheduleSchema, publicHallSchema } from './hall.js';

/**
 * Public projection of an active hall: public fields, base hourly rate and weekly schedule.
 *
 * @remarks `baseHourlyRate` is the fallback pricing rule rate in kopecks, shown as «от X ₽/час» in the hall list; the exact price is calculated by the public quote endpoint. See {@link http://localhost:3002/docs/features/public-booking#api | Public booking API}.
 */
export const publicHallDetailsSchema = publicHallSchema.extend({
  baseHourlyRate: minorUnitsSchema,
  schedule: hallScheduleSchema,
});

/**
 * Public projection of an active hall with base rate and schedule.
 *
 * @remarks See {@link http://localhost:3002/docs/features/public-booking#api | Public booking API}.
 */
export type PublicHallDetails = z.infer<typeof publicHallDetailsSchema>;

/**
 * Public business profile returned by `GET /api/public/businesses/:slug`: active halls with schedules and base rates.
 *
 * @remarks Contains no owner phones, pricing rules or internal ids. See {@link http://localhost:3002/docs/features/public-booking#api | Public booking API}.
 */
export const publicBusinessSchema = z.object({
  name: z.string(),
  slug: z.string(),
  timezone: z.string(),
  halls: z.array(publicHallDetailsSchema),
});

/**
 * Public business profile.
 *
 * @remarks See {@link http://localhost:3002/docs/features/public-booking#api | Public booking API}.
 */
export type PublicBusiness = z.infer<typeof publicBusinessSchema>;
