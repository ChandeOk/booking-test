import { z } from 'zod';
import {
  dayOfWeekSchema,
  isoDateTimeSchema,
  minorUnitsSchema,
  minuteOfDaySchema,
  positiveMinorUnitsSchema,
  promoCodeValueSchema,
  uuidSchema,
} from './common.js';

/**
 * Pricing rule: price per hour for a hall, weekday, time-of-day window and duration tier.
 *
 * @remarks `dayOfWeek = null` means any day; `durationFromMinutes` is the minimum total booking duration for the rule. See {@link http://localhost:3002/docs/features/pricing | Pricing}.
 */
export const pricingRuleSchema = z.object({
  id: uuidSchema,
  businessId: uuidSchema,
  hallId: uuidSchema,
  dayOfWeek: dayOfWeekSchema.nullable(),
  startsAtMinute: minuteOfDaySchema,
  endsAtMinute: minuteOfDaySchema,
  durationFromMinutes: z.number().int().min(0),
  pricePerHour: minorUnitsSchema,
  createdAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema,
});

/**
 * Pricing rule entity.
 *
 * @remarks See {@link http://localhost:3002/docs/features/pricing | Pricing}.
 */
export type PricingRule = z.infer<typeof pricingRuleSchema>;

/**
 * Request body of `POST /api/businesses/:businessId/halls/:hallId/pricing-rules`.
 *
 * @remarks See {@link http://localhost:3002/docs/features/pricing | Pricing}.
 */
export const createPricingRuleSchema = z
  .object({
    dayOfWeek: dayOfWeekSchema.nullable().optional(),
    startsAtMinute: minuteOfDaySchema,
    endsAtMinute: minuteOfDaySchema,
    durationFromMinutes: z.number().int().min(0).max(1440).default(0),
    pricePerHour: positiveMinorUnitsSchema,
  })
  .superRefine((pricingRule, ctx) => {
    if (pricingRule.startsAtMinute >= pricingRule.endsAtMinute) {
      ctx.addIssue({
        code: 'custom',
        path: ['endsAtMinute'],
        message: 'endsAtMinute must be greater than startsAtMinute',
      });
    }
  });

/**
 * Input of `POST /api/businesses/:businessId/halls/:hallId/pricing-rules`.
 *
 * @remarks See {@link http://localhost:3002/docs/features/pricing | Pricing}.
 */
export type CreatePricingRuleInput = z.infer<typeof createPricingRuleSchema>;

/**
 * Request body of `PATCH /api/businesses/:businessId/halls/:hallId/pricing-rules/:ruleId`.
 *
 * @remarks The service validates the merged rule (`startsAtMinute < endsAtMinute`) after applying the patch. See {@link http://localhost:3002/docs/features/pricing | Pricing}.
 */
export const updatePricingRuleSchema = z
  .object({
    dayOfWeek: dayOfWeekSchema.nullable().optional(),
    startsAtMinute: minuteOfDaySchema.optional(),
    endsAtMinute: minuteOfDaySchema.optional(),
    durationFromMinutes: z.number().int().min(0).max(1440).optional(),
    pricePerHour: positiveMinorUnitsSchema.optional(),
  })
  .superRefine((pricingRule, ctx) => {
    if (
      pricingRule.startsAtMinute !== undefined &&
      pricingRule.endsAtMinute !== undefined &&
      pricingRule.startsAtMinute >= pricingRule.endsAtMinute
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['endsAtMinute'],
        message: 'endsAtMinute must be greater than startsAtMinute',
      });
    }
  });

/**
 * Input of `PATCH /api/businesses/:businessId/halls/:hallId/pricing-rules/:ruleId`.
 *
 * @remarks See {@link http://localhost:3002/docs/features/pricing | Pricing}.
 */
export type UpdatePricingRuleInput = z.infer<typeof updatePricingRuleSchema>;

/**
 * Request body of the admin and public quote endpoints.
 *
 * @remarks See {@link http://localhost:3002/docs/features/pricing | Pricing}.
 */
export const quoteRequestSchema = z
  .object({
    hallId: uuidSchema,
    startsAt: isoDateTimeSchema,
    endsAt: isoDateTimeSchema,
    promoCode: promoCodeValueSchema.optional(),
  })
  .superRefine((quoteRequest, ctx) => {
    if (new Date(quoteRequest.startsAt).getTime() >= new Date(quoteRequest.endsAt).getTime()) {
      ctx.addIssue({
        code: 'custom',
        path: ['endsAt'],
        message: 'endsAt must be after startsAt',
      });
    }
  });

/**
 * Input of the quote endpoints.
 *
 * @remarks See {@link http://localhost:3002/docs/features/pricing | Pricing}.
 */
export type QuoteRequest = z.infer<typeof quoteRequestSchema>;

/**
 * One pricing segment of a booking interval.
 *
 * @remarks See {@link http://localhost:3002/docs/features/pricing | Pricing}.
 */
export const quoteSegmentSchema = z.object({
  from: isoDateTimeSchema,
  to: isoDateTimeSchema,
  dayOfWeek: dayOfWeekSchema,
  pricingRuleId: uuidSchema,
  pricePerHour: minorUnitsSchema,
  minutes: z.number().int().positive(),
  amount: minorUnitsSchema,
});

/**
 * One pricing segment of a booking interval.
 *
 * @remarks See {@link http://localhost:3002/docs/features/pricing | Pricing}.
 */
export type QuoteSegment = z.infer<typeof quoteSegmentSchema>;

/**
 * Response body of the quote endpoints: totals and per-segment breakdown.
 *
 * @remarks All amounts are in kopecks. See {@link http://localhost:3002/docs/features/pricing | Pricing}.
 */
export const quoteResponseSchema = z.object({
  baseAmount: minorUnitsSchema,
  discountAmount: minorUnitsSchema,
  totalAmount: minorUnitsSchema,
  totalMinutes: z.number().int().positive(),
  segments: z.array(quoteSegmentSchema),
});

/**
 * Response body of the quote endpoints.
 *
 * @remarks See {@link http://localhost:3002/docs/features/pricing | Pricing}.
 */
export type QuoteResponse = z.infer<typeof quoteResponseSchema>;
