import { z } from 'zod';
import {
  dayOfWeekSchema,
  isoDateTimeSchema,
  minorUnitsSchema,
  minuteOfDaySchema,
  promoCodeValueSchema,
  uuidSchema,
} from './common.js';

/**
 * Pricing rule: price per hour for a hall, weekday, time-of-day window and duration tier.
 *
 * @remarks `dayOfWeek = null` means any day; `durationFromMinutes` is the minimum total booking duration for the rule; `isFallback = true` marks the undeletable base tariff rule created with the hall. See {@link http://localhost:3002/docs/features/pricing | Pricing}.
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
  isFallback: z.boolean(),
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
    pricePerHour: minorUnitsSchema,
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
    pricePerHour: minorUnitsSchema.optional(),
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

/**
 * Subset of pricing rule fields used to analyse day/time coverage and rule specificity.
 *
 * @remarks See {@link http://localhost:3002/docs/features/pricing#model | Pricing model}.
 */
export type PricingRuleWindow = Pick<
  PricingRule,
  'dayOfWeek' | 'startsAtMinute' | 'endsAtMinute' | 'durationFromMinutes'
>;

/**
 * Time range of a weekday not covered by any base (threshold 0) pricing rule.
 *
 * @remarks Minutes are counted from midnight in the business timezone (`0..1440`); the interval is half-open `[startsAtMinute, endsAtMinute)`. See {@link http://localhost:3002/docs/features/pricing#coverage | Pricing coverage}.
 */
export const uncoveredPricingIntervalSchema = z.object({
  dayOfWeek: dayOfWeekSchema,
  startsAtMinute: minuteOfDaySchema,
  endsAtMinute: minuteOfDaySchema,
});

/**
 * Time range of a weekday not covered by base pricing rules.
 *
 * @remarks See {@link http://localhost:3002/docs/features/pricing#coverage | Pricing coverage}.
 */
export type UncoveredPricingInterval = z.infer<typeof uncoveredPricingIntervalSchema>;

/**
 * Finds weekday intervals not covered by any base pricing rule (threshold `durationFromMinutes = 0`).
 *
 * @param pricingRules - All pricing rules of a hall.
 * @returns Uncovered half-open minute ranges `[startsAtMinute, endsAtMinute)` per weekday (1–7), ordered by day and start minute.
 * @remarks Rules with a duration threshold above 0 only adjust the price of long bookings and do not cover short ones, so only threshold-0 rules count as coverage. Shared by the admin UI warning and covered by contract tests. See {@link http://localhost:3002/docs/features/pricing#coverage | Pricing coverage}.
 */
export function getUncoveredPricingIntervals(
  pricingRules: readonly PricingRuleWindow[],
): UncoveredPricingInterval[] {
  const baseRules = pricingRules.filter(
    (pricingRule) =>
      pricingRule.durationFromMinutes === 0 &&
      pricingRule.startsAtMinute < pricingRule.endsAtMinute,
  );
  const uncoveredIntervals: UncoveredPricingInterval[] = [];

  for (let dayOfWeek = 1; dayOfWeek <= 7; dayOfWeek += 1) {
    const coverageWindows = baseRules
      .filter(
        (pricingRule) => pricingRule.dayOfWeek === null || pricingRule.dayOfWeek === dayOfWeek,
      )
      .map((pricingRule) => ({
        startsAtMinute: Math.max(0, pricingRule.startsAtMinute),
        endsAtMinute: Math.min(1440, pricingRule.endsAtMinute),
      }))
      .filter((coverageWindow) => coverageWindow.startsAtMinute < coverageWindow.endsAtMinute)
      .sort(
        (leftWindow, rightWindow) =>
          leftWindow.startsAtMinute - rightWindow.startsAtMinute ||
          leftWindow.endsAtMinute - rightWindow.endsAtMinute,
      );

    let coveredUntilMinute = 0;
    for (const coverageWindow of coverageWindows) {
      if (coverageWindow.startsAtMinute > coveredUntilMinute) {
        uncoveredIntervals.push({
          dayOfWeek,
          startsAtMinute: coveredUntilMinute,
          endsAtMinute: coverageWindow.startsAtMinute,
        });
      }
      coveredUntilMinute = Math.max(coveredUntilMinute, coverageWindow.endsAtMinute);
    }
    if (coveredUntilMinute < 1440) {
      uncoveredIntervals.push({
        dayOfWeek,
        startsAtMinute: coveredUntilMinute,
        endsAtMinute: 1440,
      });
    }
  }

  return uncoveredIntervals;
}
