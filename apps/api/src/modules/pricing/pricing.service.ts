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
import { type PricingRuleRow } from '../../database/schema';
import { BusinessesRepository } from '../businesses/businesses.repository';
import { isIntervalWithinWorkingHours } from '../halls/domain/schedule';
import { HallsRepository } from '../halls/halls.repository';
import { HallsService, mapScheduleRows } from '../halls/halls.service';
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
 * hall working hours in the business timezone and pricing coverage; promo codes are applied starting from stage 8.
 * See {@link http://localhost:3002/docs/features/pricing | Pricing}.
 */
@Injectable()
export class PricingService {
  constructor(
    private readonly pricingRulesRepository: PricingRulesRepository,
    private readonly hallsRepository: HallsRepository,
    private readonly hallsService: HallsService,
    private readonly businessesRepository: BusinessesRepository,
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
   * @returns `baseAmount`, zero `discountAmount`, `totalAmount = baseAmount`, `totalMinutes` and per-segment breakdown.
   * @throws {DomainError} `HALL_NOT_FOUND`, `INVALID_TIME_RANGE`, `BOOKING_DURATION_OUT_OF_RANGE`, `BOOKING_OUTSIDE_WORKING_HOURS`, `PRICING_RULE_MISSING`.
   * @remarks `promoCode` is accepted by the contract but ignored until stage 8 (`discountAmount = 0`). See {@link http://localhost:3002/docs/features/pricing#algorithm | Pricing algorithm}.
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
      schedule: mapScheduleRows(scheduleRows),
      pricingRuleRows,
      businessTimeZone: businessRow.timezone,
      quoteRequest,
    });
  }

  /**
   * Calculates a public quote by business slug: only active halls of the business are available.
   *
   * @param slug - Public business slug.
   * @param quoteRequest - Validated `quoteRequestSchema` body `{ hallId, startsAt, endsAt, promoCode? }`.
   * @returns `baseAmount`, zero `discountAmount`, `totalAmount = baseAmount`, `totalMinutes` and per-segment breakdown.
   * @throws {DomainError} `BUSINESS_NOT_FOUND` for an unknown slug, `HALL_NOT_FOUND` for an unknown, foreign or inactive hall, quote validation errors (`INVALID_TIME_RANGE`, `BOOKING_DURATION_OUT_OF_RANGE`, `BOOKING_OUTSIDE_WORKING_HOURS`, `PRICING_RULE_MISSING`).
   * @remarks Public endpoint is marked `@Public()` and is intended for the public booking page of stage 7. See {@link http://localhost:3002/docs/features/pricing#api | Pricing API}.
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

  private buildQuote(quoteInput: {
    schedule: HallSchedule;
    pricingRuleRows: readonly PricingRuleRow[];
    businessTimeZone: string;
    quoteRequest: QuoteRequest;
  }): QuoteResponse {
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

    return {
      baseAmount: quoteCalculation.baseAmount,
      discountAmount: 0,
      totalAmount: quoteCalculation.baseAmount,
      totalMinutes: quoteCalculation.totalMinutes,
      segments: [...quoteCalculation.segments],
    };
  }
}
