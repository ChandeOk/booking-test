import {
  MAX_BOOKING_DURATION_MINUTES,
  MIN_BOOKING_DURATION_MINUTES,
  type QuoteSegment,
} from '@booking/contracts';
import { DateTime } from 'luxon';
import { DomainError } from '../../../common/errors/domain-error';
import { businessTimeToUtc, toBusinessDateTime } from '../../../common/time/time';
import type { PricingRuleShape } from './rules';

const MILLISECONDS_PER_MINUTE = 60_000;
const MINUTES_PER_HOUR = 60;
const MINUTES_PER_DAY = 1440;
const MAX_DAYS_A_BOOKING_MAY_SPAN = 370;

/**
 * Validated booking interval passed to the pricing engine.
 *
 * @remarks See {@link http://localhost:3002/docs/features/pricing#algorithm | Pricing algorithm}.
 */
export interface QuoteInterval {
  readonly startsAt: Date;
  readonly endsAt: Date;
  readonly totalMinutes: number;
}

/**
 * Input of {@link calculateQuote}.
 *
 * @remarks See {@link http://localhost:3002/docs/features/pricing#algorithm | Pricing algorithm}.
 */
export interface QuoteCalculationInput {
  readonly pricingRules: readonly PricingRuleShape[];
  readonly startsAt: Date;
  readonly endsAt: Date;
  readonly businessTimeZone: string;
}

/**
 * Result of {@link calculateQuote}.
 *
 * @remarks See {@link http://localhost:3002/docs/features/pricing#algorithm | Pricing algorithm}.
 */
export interface QuoteCalculation {
  readonly baseAmount: number;
  readonly totalMinutes: number;
  readonly segments: readonly QuoteSegment[];
}

interface SegmentAccumulator {
  readonly fromMs: number;
  readonly toMs: number;
  readonly dayOfWeek: number;
  readonly pricingRule: PricingRuleShape;
  readonly minutes: number;
  readonly numerator: number;
}

/**
 * Validates the quote interval: whole-minute alignment, positive range and duration limits (30 minutes – 24 hours).
 *
 * @param startsAt - Inclusive start instant.
 * @param endsAt - Exclusive end instant.
 * @returns Validated interval with the total duration in minutes.
 * @throws {DomainError} `INVALID_TIME_RANGE` when the range is empty/inverted or not aligned to whole minutes; `BOOKING_DURATION_OUT_OF_RANGE` when the duration is outside 30–1440 minutes.
 * @remarks Quote endpoints validate duration with the same limits as booking creation; see {@link http://localhost:3002/docs/features/pricing#errors | Pricing errors}.
 */
export function validateQuoteInterval(startsAt: Date, endsAt: Date): QuoteInterval {
  const startsAtMs = startsAt.getTime();
  const endsAtMs = endsAt.getTime();
  if (!Number.isFinite(startsAtMs) || !Number.isFinite(endsAtMs) || startsAtMs >= endsAtMs) {
    throw new DomainError('INVALID_TIME_RANGE', 'endsAt must be after startsAt');
  }
  if (startsAtMs % MILLISECONDS_PER_MINUTE !== 0 || endsAtMs % MILLISECONDS_PER_MINUTE !== 0) {
    throw new DomainError(
      'INVALID_TIME_RANGE',
      'Booking interval must be aligned to whole minutes',
    );
  }

  const totalMinutes = (endsAtMs - startsAtMs) / MILLISECONDS_PER_MINUTE;
  if (totalMinutes < MIN_BOOKING_DURATION_MINUTES || totalMinutes > MAX_BOOKING_DURATION_MINUTES) {
    throw new DomainError(
      'BOOKING_DURATION_OUT_OF_RANGE',
      `Booking duration must be between ${MIN_BOOKING_DURATION_MINUTES} and ${MAX_BOOKING_DURATION_MINUTES} minutes`,
      {
        totalMinutes,
        minMinutes: MIN_BOOKING_DURATION_MINUTES,
        maxMinutes: MAX_BOOKING_DURATION_MINUTES,
      },
    );
  }

  return { startsAt, endsAt, totalMinutes };
}

/**
 * Divides two non-negative integers and rounds the result half-up (`x.5` → next integer).
 *
 * @param numerator - Non-negative integer numerator (for example `pricePerHour × minutes` in kopecks × minutes).
 * @param denominator - Positive integer denominator (for example 60 minutes per hour).
 * @returns Rounded integer quotient.
 * @remarks Used for half-up rounding of the exact kopeck × minute total and of each segment. See {@link http://localhost:3002/docs/features/pricing#rounding | Rounding policy}.
 */
export function roundHalfUpDivide(numerator: number, denominator: number): number {
  return Math.floor((numerator * 2 + denominator) / (denominator * 2));
}

function getDaySpecificity(pricingRule: PricingRuleShape): number {
  return pricingRule.dayOfWeek === null ? 0 : 1;
}

function comparePricingSpecificity(
  leftRule: PricingRuleShape,
  rightRule: PricingRuleShape,
): number {
  const daySpecificityDifference = getDaySpecificity(rightRule) - getDaySpecificity(leftRule);
  if (daySpecificityDifference !== 0) {
    return daySpecificityDifference;
  }
  const durationThresholdDifference = rightRule.durationFromMinutes - leftRule.durationFromMinutes;
  if (durationThresholdDifference !== 0) {
    return durationThresholdDifference;
  }
  // Equal day and threshold rules must not overlap (enforced on save); keep ties deterministic.
  const windowLengthDifference =
    leftRule.endsAtMinute -
    leftRule.startsAtMinute -
    (rightRule.endsAtMinute - rightRule.startsAtMinute);
  if (windowLengthDifference !== 0) {
    return windowLengthDifference;
  }
  const startMinuteDifference = leftRule.startsAtMinute - rightRule.startsAtMinute;
  if (startMinuteDifference !== 0) {
    return startMinuteDifference;
  }
  return leftRule.id.localeCompare(rightRule.id);
}

function getLocalMinuteOfDay(localDateTime: DateTime): number {
  return localDateTime.hour * 60 + localDateTime.minute;
}

function collectBoundaryInstants(
  quoteInterval: QuoteInterval,
  pricingRules: readonly PricingRuleShape[],
  businessTimeZone: string,
  firstLocalDate: string,
  lastLocalDate: string,
): number[] {
  const intervalStartMs = quoteInterval.startsAt.getTime();
  const intervalEndMs = quoteInterval.endsAt.getTime();
  const boundaryMs = new Set<number>([intervalStartMs, intervalEndMs]);

  let cursorDate = DateTime.fromISO(firstLocalDate, { zone: businessTimeZone });
  const finalDate = DateTime.fromISO(lastLocalDate, { zone: businessTimeZone });
  for (
    let dayOffset = 0;
    dayOffset < MAX_DAYS_A_BOOKING_MAY_SPAN && cursorDate.toMillis() <= finalDate.toMillis();
    dayOffset += 1
  ) {
    const localDate = cursorDate.toISODate();
    if (localDate === null) {
      throw new DomainError('INVALID_TIME_RANGE', `Invalid local date: ${firstLocalDate}`);
    }

    const dayBoundaries = [
      businessTimeToUtc(localDate, 0, businessTimeZone).getTime(),
      businessTimeToUtc(localDate, MINUTES_PER_DAY, businessTimeZone).getTime(),
    ];
    for (const dayBoundaryMs of dayBoundaries) {
      if (dayBoundaryMs > intervalStartMs && dayBoundaryMs < intervalEndMs) {
        boundaryMs.add(dayBoundaryMs);
      }
    }

    const weekday = cursorDate.weekday;
    for (const pricingRule of pricingRules) {
      if (pricingRule.dayOfWeek !== null && pricingRule.dayOfWeek !== weekday) {
        continue;
      }
      for (const windowMinute of [pricingRule.startsAtMinute, pricingRule.endsAtMinute]) {
        if (windowMinute <= 0 || windowMinute >= MINUTES_PER_DAY) {
          continue;
        }
        const windowBoundaryMs = businessTimeToUtc(
          localDate,
          windowMinute,
          businessTimeZone,
        ).getTime();
        if (windowBoundaryMs > intervalStartMs && windowBoundaryMs < intervalEndMs) {
          boundaryMs.add(windowBoundaryMs);
        }
      }
    }

    cursorDate = cursorDate.plus({ days: 1 });
  }

  return [...boundaryMs].sort((leftBoundary, rightBoundary) => leftBoundary - rightBoundary);
}

function selectPricingRule(
  pricingRules: readonly PricingRuleShape[],
  segmentInfo: {
    readonly dayOfWeek: number;
    readonly startsAtMinute: number;
    readonly endsAtMinute: number;
    readonly totalMinutes: number;
    readonly fromMs: number;
    readonly toMs: number;
  },
): PricingRuleShape {
  const matchingRules = pricingRules.filter(
    (pricingRule) =>
      (pricingRule.dayOfWeek === null || pricingRule.dayOfWeek === segmentInfo.dayOfWeek) &&
      pricingRule.startsAtMinute <= segmentInfo.startsAtMinute &&
      segmentInfo.endsAtMinute <= pricingRule.endsAtMinute &&
      pricingRule.durationFromMinutes <= segmentInfo.totalMinutes,
  );
  const sortedMatchingRules = [...matchingRules].sort(comparePricingSpecificity);
  const selectedRule = sortedMatchingRules[0];
  if (selectedRule === undefined) {
    throw new DomainError(
      'PRICING_RULE_MISSING',
      'No pricing rule covers part of the booking interval',
      {
        from: new Date(segmentInfo.fromMs).toISOString(),
        to: new Date(segmentInfo.toMs).toISOString(),
        dayOfWeek: segmentInfo.dayOfWeek,
        startsAtMinute: segmentInfo.startsAtMinute,
        endsAtMinute: segmentInfo.endsAtMinute,
        totalMinutes: segmentInfo.totalMinutes,
      },
    );
  }
  return selectedRule;
}

/**
 * Splits a booking interval by local day and pricing window boundaries, selects a rule per segment,
 * and calculates the base price with half-up rounding.
 *
 * @param input - Hall pricing rules, booking interval `[startsAt, endsAt)` and business IANA timezone.
 * @returns Base amount in kopecks, total minutes and per-segment breakdown; `Σ segments[].amount === baseAmount`.
 * @throws {DomainError} `INVALID_TIME_RANGE` for an inverted or non-whole-minute interval, `BOOKING_DURATION_OUT_OF_RANGE` outside 30–1440 minutes, `PRICING_RULE_MISSING` when a segment has no covering rule.
 * @remarks Rule choice: specific weekday beats «any day», then larger `durationFromMinutes` wins; the segment window must lie inside `[startsAtMinute, endsAtMinute)`. The exact total is accumulated in kopeck × minute and rounded half-up; each segment is rounded half-up and the kopeck residual is applied from the last segment backwards without making any amount negative. See {@link http://localhost:3002/docs/features/pricing#algorithm | Pricing algorithm}.
 */
export function calculateQuote(input: QuoteCalculationInput): QuoteCalculation {
  const quoteInterval = validateQuoteInterval(input.startsAt, input.endsAt);
  const startLocalDateTime = toBusinessDateTime(quoteInterval.startsAt, input.businessTimeZone);
  const firstLocalDate = startLocalDateTime.toISODate();
  const lastLocalDate = toBusinessDateTime(quoteInterval.endsAt, input.businessTimeZone)
    .minus({ milliseconds: 1 })
    .toISODate();
  if (firstLocalDate === null || lastLocalDate === null) {
    throw new DomainError(
      'INVALID_TIME_RANGE',
      'Booking interval is outside the supported date range',
    );
  }

  const sortedBoundaries = collectBoundaryInstants(
    quoteInterval,
    input.pricingRules,
    input.businessTimeZone,
    firstLocalDate,
    lastLocalDate,
  );

  const segmentAccumulators: SegmentAccumulator[] = [];
  let totalNumerator = 0;

  for (let boundaryIndex = 0; boundaryIndex < sortedBoundaries.length - 1; boundaryIndex += 1) {
    const fromMs = sortedBoundaries[boundaryIndex];
    const toMs = sortedBoundaries[boundaryIndex + 1];
    if (fromMs === undefined || toMs === undefined || fromMs === toMs) {
      continue;
    }

    const segmentStartLocal = toBusinessDateTime(new Date(fromMs), input.businessTimeZone);
    const segmentEndLocal = toBusinessDateTime(new Date(toMs), input.businessTimeZone);
    const startsAtMinute = getLocalMinuteOfDay(segmentStartLocal);
    const endsAtMinute = segmentEndLocal.hasSame(segmentStartLocal, 'day')
      ? getLocalMinuteOfDay(segmentEndLocal)
      : MINUTES_PER_DAY;
    const segmentMinutes = (toMs - fromMs) / MILLISECONDS_PER_MINUTE;
    if (!Number.isInteger(segmentMinutes) || segmentMinutes <= 0) {
      throw new DomainError(
        'INVALID_TIME_RANGE',
        'Pricing segments must have a positive whole number of minutes',
      );
    }

    const dayOfWeek = segmentStartLocal.weekday;
    const selectedRule = selectPricingRule(input.pricingRules, {
      dayOfWeek,
      startsAtMinute,
      endsAtMinute,
      totalMinutes: quoteInterval.totalMinutes,
      fromMs,
      toMs,
    });
    const segmentNumerator = selectedRule.pricePerHour * segmentMinutes;
    totalNumerator += segmentNumerator;

    segmentAccumulators.push({
      fromMs,
      toMs,
      dayOfWeek,
      pricingRule: selectedRule,
      minutes: segmentMinutes,
      numerator: segmentNumerator,
    });
  }

  if (segmentAccumulators.length === 0) {
    throw new DomainError('INVALID_TIME_RANGE', 'Booking interval produced no pricing segments');
  }

  const baseAmount = roundHalfUpDivide(totalNumerator, MINUTES_PER_HOUR);
  const segmentAmounts = segmentAccumulators.map((segmentAccumulator) =>
    roundHalfUpDivide(segmentAccumulator.numerator, MINUTES_PER_HOUR),
  );
  const roundedSum = segmentAmounts.reduce((sum, amount) => sum + amount, 0);
  let roundingResidual = baseAmount - roundedSum;
  for (
    let segmentIndex = segmentAmounts.length - 1;
    segmentIndex >= 0 && roundingResidual !== 0;
    segmentIndex -= 1
  ) {
    const currentAmount = segmentAmounts[segmentIndex] ?? 0;
    const proposedAmount = currentAmount + roundingResidual;
    if (proposedAmount >= 0) {
      segmentAmounts[segmentIndex] = proposedAmount;
      roundingResidual = 0;
    } else {
      segmentAmounts[segmentIndex] = 0;
      roundingResidual = proposedAmount;
    }
  }
  if (roundingResidual !== 0) {
    throw new Error('Failed to distribute the pricing rounding residual');
  }

  const segments: QuoteSegment[] = segmentAccumulators.map((segmentAccumulator, segmentIndex) => ({
    from: new Date(segmentAccumulator.fromMs).toISOString(),
    to: new Date(segmentAccumulator.toMs).toISOString(),
    dayOfWeek: segmentAccumulator.dayOfWeek,
    pricingRuleId: segmentAccumulator.pricingRule.id,
    pricePerHour: segmentAccumulator.pricingRule.pricePerHour,
    minutes: segmentAccumulator.minutes,
    amount: segmentAmounts[segmentIndex] ?? 0,
  }));

  return { baseAmount, totalMinutes: quoteInterval.totalMinutes, segments };
}
