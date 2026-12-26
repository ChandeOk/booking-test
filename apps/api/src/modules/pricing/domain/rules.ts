import type { PricingRule, ValidationIssue } from '@booking/contracts';
import { DomainError } from '../../../common/errors/domain-error';

const MAX_MINUTE_OF_DAY = 1440;

/**
 * Fields of a pricing rule needed by the domain logic (without timestamps and tenant keys).
 *
 * @remarks Matches both API entities and Drizzle rows. See {@link http://localhost:3002/docs/features/pricing#model | Pricing model}.
 */
export type PricingRuleShape = Pick<
  PricingRule,
  'id' | 'dayOfWeek' | 'startsAtMinute' | 'endsAtMinute' | 'durationFromMinutes' | 'pricePerHour'
>;

/**
 * Fields of a new or merged pricing rule before it is saved.
 *
 * @remarks See {@link http://localhost:3002/docs/features/pricing#model | Pricing model}.
 */
export type NewPricingRuleShape = Omit<PricingRuleShape, 'id'>;

function isMinuteInDayRange(minuteOfDay: number): boolean {
  return Number.isInteger(minuteOfDay) && minuteOfDay >= 0 && minuteOfDay <= MAX_MINUTE_OF_DAY;
}

/**
 * Validates a pricing rule independently of the request schema.
 *
 * @param pricingRule - Candidate or merged pricing rule.
 * @returns Validation issues with dotted paths; an empty array means the rule is valid.
 * @remarks Checks day of week (`1..7` or `null`), `startsAtMinute < endsAtMinute`, bounds `0..1440`, non-negative duration threshold and non-negative integer rate. See {@link http://localhost:3002/docs/features/pricing#validation | Pricing validation}.
 */
export function getPricingRuleValidationIssues(
  pricingRule: NewPricingRuleShape,
): ValidationIssue[] {
  const validationIssues: ValidationIssue[] = [];

  if (
    pricingRule.dayOfWeek !== null &&
    (!Number.isInteger(pricingRule.dayOfWeek) ||
      pricingRule.dayOfWeek < 1 ||
      pricingRule.dayOfWeek > 7)
  ) {
    validationIssues.push({
      path: 'dayOfWeek',
      message: 'dayOfWeek must be between 1 and 7 or null',
    });
  }

  if (
    !isMinuteInDayRange(pricingRule.startsAtMinute) ||
    !isMinuteInDayRange(pricingRule.endsAtMinute)
  ) {
    validationIssues.push({
      path: 'startsAtMinute',
      message: 'Time bounds must be between 00:00 and 24:00',
    });
  } else if (pricingRule.startsAtMinute >= pricingRule.endsAtMinute) {
    validationIssues.push({
      path: 'endsAtMinute',
      message: 'endsAtMinute must be greater than startsAtMinute',
    });
  }

  if (
    !Number.isInteger(pricingRule.durationFromMinutes) ||
    pricingRule.durationFromMinutes < 0 ||
    pricingRule.durationFromMinutes > MAX_MINUTE_OF_DAY
  ) {
    validationIssues.push({
      path: 'durationFromMinutes',
      message: 'durationFromMinutes must be between 0 and 1440',
    });
  }

  if (!Number.isInteger(pricingRule.pricePerHour) || pricingRule.pricePerHour < 0) {
    validationIssues.push({
      path: 'pricePerHour',
      message: 'pricePerHour must be a non-negative integer amount in kopecks',
    });
  }

  return validationIssues;
}

/**
 * Throws `PRICING_RULE_INVALID` when the pricing rule fails domain validation.
 *
 * @param pricingRule - Candidate or merged pricing rule.
 * @throws {DomainError} `PRICING_RULE_INVALID` (422) with `details` as `ValidationIssue[]`.
 * @remarks Service-level guard in addition to `createPricingRuleSchema`/`updatePricingRuleSchema`. See {@link http://localhost:3002/docs/features/pricing#validation | Pricing validation}.
 */
export function assertValidPricingRule(pricingRule: NewPricingRuleShape): void {
  const validationIssues = getPricingRuleValidationIssues(pricingRule);
  if (validationIssues.length > 0) {
    throw new DomainError('PRICING_RULE_INVALID', 'Pricing rule is invalid', validationIssues);
  }
}

/**
 * Two rules have the same specificity when they apply to the same day of week (`1..7` or `null`)
 * and the same duration threshold.
 *
 * @param leftRule - First rule.
 * @param rightRule - Second rule.
 * @returns `true` when both rule specificity parts match.
 * @remarks Same-specificity rules must not overlap in time. See {@link http://localhost:3002/docs/features/pricing#conflicts | Pricing conflicts}.
 */
export function haveSamePricingSpecificity(
  leftRule: NewPricingRuleShape,
  rightRule: NewPricingRuleShape,
): boolean {
  return (
    leftRule.dayOfWeek === rightRule.dayOfWeek &&
    leftRule.durationFromMinutes === rightRule.durationFromMinutes
  );
}

/**
 * Checks whether two half-open time windows `[startsAtMinute, endsAtMinute)` overlap.
 *
 * @param leftRule - First rule.
 * @param rightRule - Second rule.
 * @returns `true` when the windows share at least one minute; touching boundaries do not overlap.
 * @remarks See {@link http://localhost:3002/docs/features/pricing#conflicts | Pricing conflicts}.
 */
export function doPricingWindowsOverlap(
  leftRule: NewPricingRuleShape,
  rightRule: NewPricingRuleShape,
): boolean {
  return (
    leftRule.startsAtMinute < rightRule.endsAtMinute &&
    rightRule.startsAtMinute < leftRule.endsAtMinute
  );
}

/**
 * Finds an existing rule of the same hall that conflicts with the candidate rule.
 *
 * @param existingRules - All pricing rules of the hall.
 * @param candidateRule - New or merged rule being saved.
 * @param excludeRuleId - Id of the rule being updated (excluded from the comparison).
 * @returns The first conflicting rule, or `undefined` when there is no ambiguity.
 * @remarks A conflict is two rules with the same `dayOfWeek` and `durationFromMinutes` whose windows overlap; such rules would be equally specific for the same segment. See {@link http://localhost:3002/docs/features/pricing#conflicts | Pricing conflicts}.
 */
export function findConflictingPricingRule(
  existingRules: readonly PricingRuleShape[],
  candidateRule: NewPricingRuleShape,
  excludeRuleId?: string,
): PricingRuleShape | undefined {
  return existingRules.find(
    (existingRule) =>
      existingRule.id !== excludeRuleId &&
      haveSamePricingSpecificity(existingRule, candidateRule) &&
      doPricingWindowsOverlap(existingRule, candidateRule),
  );
}
