import { z } from 'zod';
import {
  dayOfWeekSchema,
  isoDateTimeSchema,
  minuteOfDaySchema,
  positiveMinorUnitsSchema,
  uuidSchema,
} from './common.js';

/**
 * Default opening minute of a new hall schedule (10:00).
 *
 * @remarks See {@link http://localhost:3002/docs/features/schedule | Schedule}.
 */
export const DEFAULT_OPENING_MINUTE = 600;

/**
 * Default closing minute of a new hall schedule (22:00).
 *
 * @remarks See {@link http://localhost:3002/docs/features/schedule | Schedule}.
 */
export const DEFAULT_CLOSING_MINUTE = 1320;

/**
 * Default base hourly rate of a new hall: 1500.00 RUB in kopecks.
 *
 * @remarks See {@link http://localhost:3002/docs/features/pricing | Pricing}.
 */
export const DEFAULT_BASE_HOURLY_RATE = 150_000;

/**
 * Request body of `POST /api/businesses/:businessId/halls`.
 *
 * @remarks `baseHourlyRate` seeds the fallback pricing rule of the hall. See {@link http://localhost:3002/docs/features/businesses-and-halls | Businesses and halls}.
 */
export const createHallSchema = z.object({
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().max(500).nullish(),
  capacity: z.number().int().min(1).max(10_000).nullish(),
  baseHourlyRate: positiveMinorUnitsSchema.optional(),
});

/**
 * Input of `POST /api/businesses/:businessId/halls`.
 *
 * @remarks See {@link http://localhost:3002/docs/features/businesses-and-halls | Businesses and halls}.
 */
export type CreateHallInput = z.infer<typeof createHallSchema>;

/**
 * Request body of `PATCH /api/businesses/:businessId/halls/:hallId`.
 *
 * @remarks See {@link http://localhost:3002/docs/features/businesses-and-halls | Businesses and halls}.
 */
export const updateHallSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  description: z.string().trim().max(500).nullable().optional(),
  capacity: z.number().int().min(1).max(10_000).nullable().optional(),
  sortOrder: z.number().int().min(0).max(10_000).optional(),
  isActive: z.boolean().optional(),
});

/**
 * Input of `PATCH /api/businesses/:businessId/halls/:hallId`.
 *
 * @remarks See {@link http://localhost:3002/docs/features/businesses-and-halls | Businesses and halls}.
 */
export type UpdateHallInput = z.infer<typeof updateHallSchema>;

/**
 * Hall entity as returned by the admin API.
 *
 * @remarks See {@link http://localhost:3002/docs/architecture/domain-model | Domain model}.
 */
export const hallSchema = z.object({
  id: uuidSchema,
  businessId: uuidSchema,
  name: z.string(),
  description: z.string().nullable(),
  capacity: z.number().int().nullable(),
  sortOrder: z.number().int(),
  isActive: z.boolean(),
  createdAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema,
});

/**
 * Hall entity returned by the admin API.
 *
 * @remarks See {@link http://localhost:3002/docs/architecture/domain-model | Domain model}.
 */
export type Hall = z.infer<typeof hallSchema>;

/**
 * Public projection of a hall shown on the booking page.
 *
 * @remarks See {@link http://localhost:3002/docs/features/public-booking | Public booking}.
 */
export const publicHallSchema = z.object({
  id: uuidSchema,
  name: z.string(),
  description: z.string().nullable(),
  capacity: z.number().int().nullable(),
});

/**
 * Public projection of a hall.
 *
 * @remarks See {@link http://localhost:3002/docs/features/public-booking | Public booking}.
 */
export type PublicHall = z.infer<typeof publicHallSchema>;

/**
 * Working hours of one weekday in the business timezone.
 *
 * @remarks For a non-working day `opensAtMinute`/`closesAtMinute` are ignored. See {@link http://localhost:3002/docs/features/schedule | Schedule}.
 */
export const hallScheduleDaySchema = z
  .object({
    dayOfWeek: dayOfWeekSchema,
    isWorking: z.boolean(),
    opensAtMinute: minuteOfDaySchema,
    closesAtMinute: minuteOfDaySchema,
  })
  .superRefine((scheduleDay, ctx) => {
    if (!scheduleDay.isWorking) {
      return;
    }
    if (scheduleDay.opensAtMinute >= scheduleDay.closesAtMinute) {
      ctx.addIssue({
        code: 'custom',
        path: ['closesAtMinute'],
        message: 'closesAtMinute must be greater than opensAtMinute for a working day',
      });
    }
  });

/**
 * Working hours of one weekday.
 *
 * @remarks See {@link http://localhost:3002/docs/features/schedule | Schedule}.
 */
export type HallScheduleDay = z.infer<typeof hallScheduleDaySchema>;

/**
 * Request and response body of `PUT /api/businesses/:businessId/halls/:hallId/schedule`.
 *
 * @remarks Must contain each of the 7 weekdays exactly once. See {@link http://localhost:3002/docs/features/schedule | Schedule}.
 */
export const hallScheduleSchema = z
  .object({
    days: z.array(hallScheduleDaySchema).length(7),
  })
  .superRefine((hallSchedule, ctx) => {
    const uniqueDays = new Set(hallSchedule.days.map((scheduleDay) => scheduleDay.dayOfWeek));
    if (uniqueDays.size !== 7) {
      ctx.addIssue({
        code: 'custom',
        path: ['days'],
        message: 'Schedule must contain each day of week exactly once',
      });
    }
  });

/**
 * Weekly schedule of a hall.
 *
 * @remarks See {@link http://localhost:3002/docs/features/schedule | Schedule}.
 */
export type HallSchedule = z.infer<typeof hallScheduleSchema>;

/**
 * Creates the default schedule of a new hall: all 7 weekdays are working, 10:00–22:00.
 *
 * @returns Complete weekly schedule `{ days }` with days 1–7 in ISO order.
 * @remarks Shared by the API (rows inserted on hall creation) and the web wizard / schedule editor. See {@link http://localhost:3002/docs/features/schedule#defaults | Default schedule}.
 */
export function createDefaultHallSchedule(): HallSchedule {
  const days: HallScheduleDay[] = [1, 2, 3, 4, 5, 6, 7].map((dayOfWeek) => ({
    dayOfWeek,
    isWorking: true,
    opensAtMinute: DEFAULT_OPENING_MINUTE,
    closesAtMinute: DEFAULT_CLOSING_MINUTE,
  }));
  return { days };
}
