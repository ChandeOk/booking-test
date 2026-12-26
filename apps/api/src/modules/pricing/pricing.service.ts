import {
  type CreatePricingRuleInput,
  type HallSchedule,
  type PricingRule,
  type QuoteRequest,
  type QuoteResponse,
  type UpdatePricingRuleInput,
  uuidSchema,
} from '@booking/contracts';
import { Injectable } from '@nestjs/common';
import { DomainError } from '../../common/errors/domain-error';
import type { TenantScope } from '../../common/tenant/tenant-scope';
import { type PricingRuleRow, type PromoCodeRow } from '../../database/schema';
import { BusinessesRepository } from '../businesses/businesses.repository';
import { isIntervalWithinWorkingHours } from '../halls/domain/schedule';
import { HallsRepository } from '../halls/halls.repository';
import { HallsService, mapScheduleRows } from '../halls/halls.service';
import { calculatePromoDiscountAmount } from '../promo-codes/domain/promo';
import { PromoCodesService } from '../promo-codes/promo-codes.service';
import { calculateQuote, validateQuoteInterval } from './domain/quote';
import {
  assertValidPricingRule,
  findConflictingPricingRule,
  type NewPricingRuleShape,
} from './domain/rules';
import { PricingRulesRepository } from './pricing-rules.repository';

/**
 * Maps a pricing rule row to the API entity with ISO timestamps.
 *
 * @param pricingRuleRow - Row of the `pricing_rules` table.
 * @returns Pricing rule entity returned by the admin API.
 * @remarks See {@link http://localhost:3002/docs/features/pricing#model | Pricing model}.
 */
export function mapPricingRuleRow(pricingRuleRow: PricingRuleRow): PricingRule {
  return {
    id: pricingRuleRow.id,
    businessId: pricingRuleRow.businessId,
    hallId: pricingRuleRow.hallId,
    dayOfWeek: pricingRuleRow.dayOfWeek,
    startsAtMinute: pricingRuleRow.startsAtMinute,
    endsAtMinute: pricingRuleRow.endsAtMinute,
    durationFromMinutes: pricingRuleRow.durationFromMinutes,
    pricePerHour: pricingRuleRow.pricePerHour,
    isFallback: pricingRuleRow.isFallback,
    createdAt: pricingRuleRow.createdAt.toISOString(),
    updatedAt: pricingRuleRow.updatedAt.toISOString(),
  };
}

/**
 * Pricing use cases: pricing rule CRUD, conflict and validity checks, and admin/public quotes.
 *
 * @remarks Rules are managed by both `owner` and `admin` members of the business. The fallback base tariff rule
 * (all days, 00:00–24:00, threshold 0) can be edited but never deleted. Quote checks duration (30–1440 minutes),
 * hall working hours in the business timezone, pricing coverage and, when `promoCode` is present, promo code
 * eligibility (returning `PROMO_CODE_*` errors). See {@link http://localhost:3002/docs/features/pricing | Pricing}
 * and {@link http://localhost:3002/docs/features/promo-codes#eligibility | Promo code eligibility}.
 */
@Injectable()
export class PricingService {
  constructor(
    private readonly pricingRulesRepository: PricingRulesRepository,
    private readonly hallsRepository: HallsRepository,
    private readonly hallsService: HallsService,
    private readonly businessesRepository: BusinessesRepository,
    private readonly promoCodesService: PromoCodesService,
  ) {}

  /**
   * Lists pricing rules of a hall inside the tenant.
   *
   * @param tenantScope - Tenant scope resolved by `BusinessMemberGuard`.
   * @param hallId - Hall id from the route.
   * @returns Pricing rules ordered by duration threshold, day and start minute.
   * @throws {DomainError} `HALL_NOT_FOUND` for a malformed or foreign hall id.
   * @remarks See {@link http://localhost:3002/docs/features/pricing#api | Pricing API}.
   */
  async listRules(tenantScope: TenantScope, hallId: string): Promise<PricingRule[]> {
    const hall = await this.hallsService.getHall(tenantScope, hallId);
    const ruleRows = await this.pricingRulesRepository.listByHall(tenantScope.businessId, hall.id);
    return ruleRows.map(mapPricingRuleRow);
  }

  /**
   * Creates a pricing rule for a hall after validity and conflict checks.
   *
   * @param tenantScope - Tenant scope resolved by `BusinessMemberGuard`.
   * @param hallId - Hall id from the route.
   * @param ruleInput - Validated `createPricingRuleSchema` body.
   * @returns Created pricing rule entity.
   * @throws {DomainError} `HALL_NOT_FOUND` for a foreign hall, `PRICING_RULE_INVALID` for domain validation issues, `PRICING_RULE_CONFLICT` when another rule has the same day and duration threshold with an overlapping window.
   * @remarks See {@link http://localhost:3002/docs/features/pricing#conflicts | Pricing conflicts}.
   */
  async createRule(
    tenantScope: TenantScope,
    hallId: string,
    ruleInput: CreatePricingRuleInput,
  ): Promise<PricingRule> {
    const hall = await this.hallsService.getHall(tenantScope, hallId);
    const candidateRule: NewPricingRuleShape = {
      dayOfWeek: ruleInput.dayOfWeek ?? null,
      startsAtMinute: ruleInput.startsAtMinute,
      endsAtMinute: ruleInput.endsAtMinute,
      durationFromMinutes: ruleInput.durationFromMinutes,
      pricePerHour: ruleInput.pricePerHour,
    };
    assertValidPricingRule(candidateRule);

    const existingRuleRows = await this.pricingRulesRepository.listByHall(
      tenantScope.businessId,
      hall.id,
    );
    const conflictingRule = findConflictingPricingRule(existingRuleRows, candidateRule);
    if (conflictingRule !== undefined) {
      throw new DomainError(
        'PRICING_RULE_CONFLICT',
        'Pricing rule overlaps another rule with the same day and duration threshold',
        { conflictingRuleId: conflictingRule.id },
      );
    }

    const createdRule = await this.pricingRulesRepository.create({
      businessId: tenantScope.businessId,
      hallId: hall.id,
      ...candidateRule,
    });
    return mapPricingRuleRow(createdRule);
  }

  /**
   * Updates a pricing rule after merging with the stored row and re-validating validity and conflicts.
   *
   * @param tenantScope - Tenant scope resolved by `BusinessMemberGuard`.
   * @param hallId - Hall id from the route.
   * @param ruleId - Rule id from the route.
   * @param rulePatch - Validated `updatePricingRuleSchema` patch; omitted fields keep their values.
   * @returns Updated pricing rule entity.
   * @throws {DomainError} `HALL_NOT_FOUND` / `PRICING_RULE_NOT_FOUND` for foreign ids, `PRICING_RULE_INVALID` for an invalid merged rule, `PRICING_RULE_CONFLICT` when the merged rule overlaps another rule of the same specificity.
   * @remarks The fallback rule can be edited (including its window, day and threshold) but never deleted. See {@link http://localhost:3002/docs/features/pricing#fallback | Fallback pricing rule}.
   */
  async updateRule(
    tenantScope: TenantScope,
    hallId: string,
    ruleId: string,
    rulePatch: UpdatePricingRuleInput,
  ): Promise<PricingRule> {
    const hall = await this.hallsService.getHall(tenantScope, hallId);
    const existingRule = await this.findRuleRow(tenantScope, hall.id, ruleId);
    const mergedRule: NewPricingRuleShape = {
      dayOfWeek: rulePatch.dayOfWeek !== undefined ? rulePatch.dayOfWeek : existingRule.dayOfWeek,
      startsAtMinute: rulePatch.startsAtMinute ?? existingRule.startsAtMinute,
      endsAtMinute: rulePatch.endsAtMinute ?? existingRule.endsAtMinute,
      durationFromMinutes: rulePatch.durationFromMinutes ?? existingRule.durationFromMinutes,
      pricePerHour: rulePatch.pricePerHour ?? existingRule.pricePerHour,
    };
    assertValidPricingRule(mergedRule);

    const existingRuleRows = await this.pricingRulesRepository.listByHall(
      tenantScope.businessId,
      hall.id,
    );
    const conflictingRule = findConflictingPricingRule(
      existingRuleRows,
      mergedRule,
      existingRule.id,
    );
    if (conflictingRule !== undefined) {
      throw new DomainError(
        'PRICING_RULE_CONFLICT',
        'Pricing rule overlaps another rule with the same day and duration threshold',
        { conflictingRuleId: conflictingRule.id },
      );
    }

    const updatedRule = await this.pricingRulesRepository.updateById(
      tenantScope.businessId,
      hall.id,
      existingRule.id,
      rulePatch,
    );
    if (updatedRule === undefined) {
      throw new DomainError('PRICING_RULE_NOT_FOUND', 'Pricing rule not found');
    }
    return mapPricingRuleRow(updatedRule);
  }

  /**
   * Deletes a pricing rule; the fallback base tariff rule cannot be deleted.
   *
   * @param tenantScope - Tenant scope resolved by `BusinessMemberGuard`.
   * @param hallId - Hall id from the route.
   * @param ruleId - Rule id from the route.
   * @throws {DomainError} `HALL_NOT_FOUND` / `PRICING_RULE_NOT_FOUND` for foreign ids, `PRICING_RULE_CONFLICT` when trying to delete the fallback rule.
   * @remarks See {@link http://localhost:3002/docs/features/pricing#fallback | Fallback pricing rule}.
   */
  async deleteRule(tenantScope: TenantScope, hallId: string, ruleId: string): Promise<void> {
    const hall = await this.hallsService.getHall(tenantScope, hallId);
    const existingRule = await this.findRuleRow(tenantScope, hall.id, ruleId);
    if (existingRule.isFallback) {
      throw new DomainError('PRICING_RULE_CONFLICT', 'The fallback pricing rule cannot be deleted');
    }
    const isDeleted = await this.pricingRulesRepository.deleteById(
      tenantScope.businessId,
      hall.id,
      existingRule.id,
    );
    if (!isDeleted) {
      throw new DomainError('PRICING_RULE_NOT_FOUND', 'Pricing rule not found');
    }
  }

  /**
   * Calculates a quote for a hall of the current tenant (admin quote, inactive halls are allowed).
   *
   * @param tenantScope - Tenant scope resolved by `BusinessMemberGuard`.
   * @param quoteRequest - Validated `quoteRequestSchema` body `{ hallId, startsAt, endsAt, promoCode? }`.
   * @returns `baseAmount`, `discountAmount` (0 without promo code), `totalAmount = baseAmount − discountAmount`, `totalMinutes` and per-segment breakdown.
   * @throws {DomainError} `HALL_NOT_FOUND`, `INVALID_TIME_RANGE`, `BOOKING_DURATION_OUT_OF_RANGE`, `BOOKING_OUTSIDE_WORKING_HOURS`, `PRICING_RULE_MISSING`, and promo code errors `PROMO_CODE_NOT_FOUND`, `PROMO_CODE_INACTIVE`, `PROMO_CODE_EXPIRED`, `PROMO_CODE_LIMIT_REACHED`, `PROMO_CODE_MIN_AMOUNT` (422) when `promoCode` is not applicable.
   * @remarks The promo code is validated against the calculated `baseAmount`. See {@link http://localhost:3002/docs/features/pricing#algorithm | Pricing algorithm} and {@link http://localhost:3002/docs/features/promo-codes#booking | Promo codes in bookings}.
   */
  async quoteForAdmin(
    tenantScope: TenantScope,
    quoteRequest: QuoteRequest,
  ): Promise<QuoteResponse> {
    const hall = await this.hallsService.getHall(tenantScope, quoteRequest.hallId);
    const businessRow = await this.businessesRepository.findById(tenantScope.businessId);
    if (businessRow === undefined) {
      throw new DomainError('BUSINESS_NOT_FOUND', 'Business not found');
    }
    const scheduleRows = await this.hallsRepository.listScheduleDays(hall.id);
    const pricingRuleRows = await this.pricingRulesRepository.listByHall(
      tenantScope.businessId,
      hall.id,
    );
    return this.buildQuote({
      businessId: tenantScope.businessId,
      schedule: mapScheduleRows(scheduleRows),
      pricingRuleRows,
      businessTimeZone: businessRow.timezone,
      quoteRequest,
    });
  }

  /**
   * Calculates a reschedule preview quote: the base price of the new interval with the booking's promo code
   * recalculated without re-checking its eligibility.
   *
   * @param tenantScope - Tenant scope resolved by `BusinessMemberGuard`.
   * @param rescheduleQuoteInput - Hall id of the booking, new interval `{ startsAt, endsAt }` and the locked promo code row (or `null`).
   * @returns `baseAmount`, recalculated `discountAmount` (0 without a promo code), `totalAmount`, `totalMinutes` and per-segment breakdown.
   * @throws {DomainError} `HALL_NOT_FOUND`, `INVALID_TIME_RANGE`, `BOOKING_DURATION_OUT_OF_RANGE`, `BOOKING_OUTSIDE_WORKING_HOURS`, `PRICING_RULE_MISSING`.
   * @remarks Inactive, expired and exhausted promo codes still apply on reschedule because the code is already attached to the booking; `percent` is recalculated from the new base and `fixed` becomes `min(value, base)`. See {@link http://localhost:3002/docs/features/promo-codes#reschedule | Promo code reschedule policy}.
   */
  async quoteForReschedule(
    tenantScope: TenantScope,
    rescheduleQuoteInput: {
      readonly hallId: string;
      readonly startsAt: string;
      readonly endsAt: string;
      readonly promoCodeRow: PromoCodeRow | null;
    },
  ): Promise<QuoteResponse> {
    const hall = await this.hallsService.getHall(tenantScope, rescheduleQuoteInput.hallId);
    const businessRow = await this.businessesRepository.findById(tenantScope.businessId);
    if (businessRow === undefined) {
      throw new DomainError('BUSINESS_NOT_FOUND', 'Business not found');
    }
    const scheduleRows = await this.hallsRepository.listScheduleDays(hall.id);
    const pricingRuleRows = await this.pricingRulesRepository.listByHall(
      tenantScope.businessId,
      hall.id,
    );
    return this.buildQuote({
      businessId: tenantScope.businessId,
      schedule: mapScheduleRows(scheduleRows),
      pricingRuleRows,
      businessTimeZone: businessRow.timezone,
      quoteRequest: {
        hallId: hall.id,
        startsAt: rescheduleQuoteInput.startsAt,
        endsAt: rescheduleQuoteInput.endsAt,
      },
      lockedPromoCodeRow: rescheduleQuoteInput.promoCodeRow,
    });
  }

  /**
   * Calculates a public quote by business slug: only active halls of the business are available.
   *
   * @param slug - Public business slug.
   * @param quoteRequest - Validated `quoteRequestSchema` body `{ hallId, startsAt, endsAt, promoCode? }`.
   * @returns `baseAmount`, `discountAmount` (0 without promo code), `totalAmount = baseAmount − discountAmount`, `totalMinutes` and per-segment breakdown.
   * @throws {DomainError} `BUSINESS_NOT_FOUND` for an unknown slug, `HALL_NOT_FOUND` for an unknown, foreign or inactive hall, quote validation errors (`INVALID_TIME_RANGE`, `BOOKING_DURATION_OUT_OF_RANGE`, `BOOKING_OUTSIDE_WORKING_HOURS`, `PRICING_RULE_MISSING`), and promo code errors `PROMO_CODE_*` (422).
   * @remarks Public endpoint is marked `@Public()`; promo code eligibility is checked against the calculated `baseAmount` exactly like in the admin quote. See {@link http://localhost:3002/docs/features/pricing#api | Pricing API} and {@link http://localhost:3002/docs/features/promo-codes#booking | Promo codes in bookings}.
   */
  async quoteForPublic(slug: string, quoteRequest: QuoteRequest): Promise<QuoteResponse> {
    const businessRow = await this.businessesRepository.findBySlug(slug);
    if (businessRow === undefined) {
      throw new DomainError('BUSINESS_NOT_FOUND', 'Business not found');
    }
    const parsedHallId = uuidSchema.safeParse(quoteRequest.hallId);
    if (!parsedHallId.success) {
      throw new DomainError('HALL_NOT_FOUND', 'Hall not found');
    }
    const hallRow = await this.hallsRepository.findById(businessRow.id, parsedHallId.data);
    if (hallRow === undefined || !hallRow.isActive) {
      throw new DomainError('HALL_NOT_FOUND', 'Hall not found');
    }
    const scheduleRows = await this.hallsRepository.listScheduleDays(hallRow.id);
    const pricingRuleRows = await this.pricingRulesRepository.listByHall(
      businessRow.id,
      hallRow.id,
    );
    return this.buildQuote({
      businessId: businessRow.id,
      schedule: mapScheduleRows(scheduleRows),
      pricingRuleRows,
      businessTimeZone: businessRow.timezone,
      quoteRequest,
    });
  }

  private async findRuleRow(
    tenantScope: TenantScope,
    hallId: string,
    ruleId: string,
  ): Promise<PricingRuleRow> {
    const parsedRuleId = uuidSchema.safeParse(ruleId);
    if (!parsedRuleId.success) {
      throw new DomainError('PRICING_RULE_NOT_FOUND', 'Pricing rule not found');
    }
    const ruleRow = await this.pricingRulesRepository.findById(
      tenantScope.businessId,
      hallId,
      parsedRuleId.data,
    );
    if (ruleRow === undefined) {
      throw new DomainError('PRICING_RULE_NOT_FOUND', 'Pricing rule not found');
    }
    return ruleRow;
  }

  private async buildQuote(quoteInput: {
    businessId: string;
    schedule: HallSchedule;
    pricingRuleRows: readonly PricingRuleRow[];
    businessTimeZone: string;
    quoteRequest: QuoteRequest;
    lockedPromoCodeRow?: PromoCodeRow | null;
  }): Promise<QuoteResponse> {
    const startsAt = new Date(quoteInput.quoteRequest.startsAt);
    const endsAt = new Date(quoteInput.quoteRequest.endsAt);
    const quoteInterval = validateQuoteInterval(startsAt, endsAt);

    const isWithinWorkingHours = isIntervalWithinWorkingHours(
      quoteInput.schedule.days,
      quoteInterval.startsAt,
      quoteInterval.endsAt,
      quoteInput.businessTimeZone,
    );
    if (!isWithinWorkingHours) {
      throw new DomainError(
        'BOOKING_OUTSIDE_WORKING_HOURS',
        'Booking interval is outside hall working hours',
      );
    }

    const quoteCalculation = calculateQuote({
      pricingRules: quoteInput.pricingRuleRows,
      startsAt: quoteInterval.startsAt,
      endsAt: quoteInterval.endsAt,
      businessTimeZone: quoteInput.businessTimeZone,
    });

    let discountAmount = 0;
    if (quoteInput.lockedPromoCodeRow !== undefined) {
      discountAmount =
        quoteInput.lockedPromoCodeRow === null
          ? 0
          : calculatePromoDiscountAmount(
              quoteInput.lockedPromoCodeRow,
              quoteCalculation.baseAmount,
            );
    } else if (quoteInput.quoteRequest.promoCode !== undefined) {
      const appliedPromoCode = await this.promoCodesService.resolvePromoCode({
        businessId: quoteInput.businessId,
        promoCode: quoteInput.quoteRequest.promoCode,
        baseAmount: quoteCalculation.baseAmount,
      });
      discountAmount = appliedPromoCode.discountAmount;
    }

    return {
      baseAmount: quoteCalculation.baseAmount,
      discountAmount,
      totalAmount: quoteCalculation.baseAmount - discountAmount,
      totalMinutes: quoteCalculation.totalMinutes,
      segments: [...quoteCalculation.segments],
    };
  }
}
