import { Injectable } from '@nestjs/common';
import { and, asc, eq, sql } from 'drizzle-orm';
import { DatabaseService } from '../../database/database.service';
import { type PricingRuleRow, pricingRules } from '../../database/schema';

/**
 * Input of {@link PricingRulesRepository.create}.
 *
 * @remarks See {@link http://localhost:3002/docs/features/pricing#model | Pricing model}.
 */
export interface CreatePricingRuleRowInput {
  readonly businessId: string;
  readonly hallId: string;
  readonly dayOfWeek: number | null;
  readonly startsAtMinute: number;
  readonly endsAtMinute: number;
  readonly durationFromMinutes: number;
  readonly pricePerHour: number;
}

/**
 * Fields accepted by {@link PricingRulesRepository.updateById}.
 *
 * @remarks Undefined fields are left unchanged; `dayOfWeek: null` explicitly sets «any day». See {@link http://localhost:3002/docs/features/pricing#model | Pricing model}.
 */
export interface PricingRulePatch {
  readonly dayOfWeek?: number | null;
  readonly startsAtMinute?: number;
  readonly endsAtMinute?: number;
  readonly durationFromMinutes?: number;
  readonly pricePerHour?: number;
}

/**
 * Tenant-scoped repository of hall pricing rules (`pricing_rules` table).
 *
 * @remarks Every query filters by `business_id` and `hall_id` from the resolved tenant scope, so foreign rules
 * and halls look like missing rows. See {@link http://localhost:3002/docs/features/pricing | Pricing}.
 */
@Injectable()
export class PricingRulesRepository {
  constructor(private readonly databaseService: DatabaseService) {}

  /**
   * Lists all pricing rules of a hall.
   *
   * @param businessId - Business id from the tenant scope.
   * @param hallId - Hall id already resolved inside the tenant.
   * @returns Rule rows ordered by duration threshold, day of week (any day first), start minute and id.
   * @remarks See {@link http://localhost:3002/docs/features/pricing#api | Pricing API}.
   */
  async listByHall(businessId: string, hallId: string): Promise<PricingRuleRow[]> {
    return this.databaseService.db
      .select()
      .from(pricingRules)
      .where(and(eq(pricingRules.businessId, businessId), eq(pricingRules.hallId, hallId)))
      .orderBy(
        asc(pricingRules.durationFromMinutes),
        sql`${pricingRules.dayOfWeek} asc nulls first`,
        asc(pricingRules.startsAtMinute),
        asc(pricingRules.id),
      );
  }

  /**
   * Lists fallback «base tariff» rules of all halls of a business.
   *
   * @param businessId - Business id.
   * @returns Fallback rule rows (`is_fallback = true`), one per hall.
   * @remarks Used by the public business profile to show «от X ₽/час» per hall. See {@link http://localhost:3002/docs/features/public-booking#api | Public booking API}.
   */
  async listFallbackByBusiness(businessId: string): Promise<PricingRuleRow[]> {
    return this.databaseService.db
      .select()
      .from(pricingRules)
      .where(and(eq(pricingRules.businessId, businessId), eq(pricingRules.isFallback, true)));
  }

  /**
   * Finds a pricing rule of a hall by id.
   *
   * @param businessId - Business id from the tenant scope.
   * @param hallId - Hall id.
   * @param ruleId - Rule id.
   * @returns Rule row or `undefined` when the rule does not exist in this hall and business.
   * @remarks See {@link http://localhost:3002/docs/features/pricing#api | Pricing API}.
   */
  async findById(
    businessId: string,
    hallId: string,
    ruleId: string,
  ): Promise<PricingRuleRow | undefined> {
    const ruleRows = await this.databaseService.db
      .select()
      .from(pricingRules)
      .where(
        and(
          eq(pricingRules.businessId, businessId),
          eq(pricingRules.hallId, hallId),
          eq(pricingRules.id, ruleId),
        ),
      )
      .limit(1);

    return ruleRows[0];
  }

  /**
   * Inserts a new pricing rule.
   *
   * @param ruleInput - Tenant keys and rule fields.
   * @returns Inserted rule row.
   * @throws {Error} When the insert returned no row.
   * @remarks See {@link http://localhost:3002/docs/features/pricing#api | Pricing API}.
   */
  async create(ruleInput: CreatePricingRuleRowInput): Promise<PricingRuleRow> {
    const insertedRows = await this.databaseService.db
      .insert(pricingRules)
      .values({
        businessId: ruleInput.businessId,
        hallId: ruleInput.hallId,
        dayOfWeek: ruleInput.dayOfWeek,
        startsAtMinute: ruleInput.startsAtMinute,
        endsAtMinute: ruleInput.endsAtMinute,
        durationFromMinutes: ruleInput.durationFromMinutes,
        pricePerHour: ruleInput.pricePerHour,
      })
      .returning();

    const insertedRule = insertedRows[0];
    if (insertedRule === undefined) {
      throw new Error('Failed to create pricing rule');
    }
    return insertedRule;
  }

  /**
   * Updates fields of a pricing rule inside the tenant.
   *
   * @param businessId - Business id from the tenant scope.
   * @param hallId - Hall id.
   * @param ruleId - Rule id.
   * @param rulePatch - Fields to change; undefined fields are kept.
   * @returns Updated rule row or `undefined` when the rule is missing.
   * @remarks See {@link http://localhost:3002/docs/features/pricing#api | Pricing API}.
   */
  async updateById(
    businessId: string,
    hallId: string,
    ruleId: string,
    rulePatch: PricingRulePatch,
  ): Promise<PricingRuleRow | undefined> {
    const updateValues: {
      updatedAt: Date;
      dayOfWeek?: number | null;
      startsAtMinute?: number;
      endsAtMinute?: number;
      durationFromMinutes?: number;
      pricePerHour?: number;
    } = { updatedAt: new Date() };
    if (rulePatch.dayOfWeek !== undefined) {
      updateValues.dayOfWeek = rulePatch.dayOfWeek;
    }
    if (rulePatch.startsAtMinute !== undefined) {
      updateValues.startsAtMinute = rulePatch.startsAtMinute;
    }
    if (rulePatch.endsAtMinute !== undefined) {
      updateValues.endsAtMinute = rulePatch.endsAtMinute;
    }
    if (rulePatch.durationFromMinutes !== undefined) {
      updateValues.durationFromMinutes = rulePatch.durationFromMinutes;
    }
    if (rulePatch.pricePerHour !== undefined) {
      updateValues.pricePerHour = rulePatch.pricePerHour;
    }

    const updatedRows = await this.databaseService.db
      .update(pricingRules)
      .set(updateValues)
      .where(
        and(
          eq(pricingRules.businessId, businessId),
          eq(pricingRules.hallId, hallId),
          eq(pricingRules.id, ruleId),
        ),
      )
      .returning();

    return updatedRows[0];
  }

  /**
   * Deletes a pricing rule inside the tenant.
   *
   * @param businessId - Business id from the tenant scope.
   * @param hallId - Hall id.
   * @param ruleId - Rule id.
   * @returns `true` when a row was deleted, `false` when the rule was not found.
   * @remarks See {@link http://localhost:3002/docs/features/pricing#api | Pricing API}.
   */
  async deleteById(businessId: string, hallId: string, ruleId: string): Promise<boolean> {
    const deletedRows = await this.databaseService.db
      .delete(pricingRules)
      .where(
        and(
          eq(pricingRules.businessId, businessId),
          eq(pricingRules.hallId, hallId),
          eq(pricingRules.id, ruleId),
        ),
      )
      .returning({ id: pricingRules.id });

    return deletedRows.length > 0;
  }
}
