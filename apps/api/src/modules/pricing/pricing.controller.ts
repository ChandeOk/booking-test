import {
  type CreatePricingRuleInput,
  createPricingRuleSchema,
  type PricingRule,
  type QuoteRequest,
  type QuoteResponse,
  quoteRequestSchema,
  type UpdatePricingRuleInput,
  updatePricingRuleSchema,
} from '@booking/contracts';
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { CurrentTenant } from '../../common/tenant/current-tenant.decorator';
import type { TenantScope } from '../../common/tenant/tenant-scope';
import { Public } from '../auth/decorators/public.decorator';
import { AuthGuard } from '../auth/guards/auth.guard';
import { BusinessMemberGuard } from '../auth/guards/business-member.guard';
import { PricingService } from './pricing.service';

/**
 * Admin HTTP endpoints of pricing: pricing rule CRUD under a hall and the admin quote.
 *
 * @remarks Every route requires a session and business membership (`AuthGuard` + `BusinessMemberGuard`); both `owner`
 * and `admin` manage pricing rules. Foreign ids are reported as `404 BUSINESS_NOT_FOUND`, `HALL_NOT_FOUND` or
 * `PRICING_RULE_NOT_FOUND`. See {@link http://localhost:3002/docs/features/pricing#api | Pricing API}.
 */
@Controller('businesses/:businessId')
@UseGuards(AuthGuard, BusinessMemberGuard)
export class PricingController {
  constructor(private readonly pricingService: PricingService) {}

  /**
   * `GET /api/businesses/:businessId/halls/:hallId/pricing-rules` — lists pricing rules of a hall.
   *
   * @param tenantScope - Tenant scope resolved by `BusinessMemberGuard`.
   * @param hallId - Hall id from the route.
   * @returns Pricing rules ordered by duration threshold, day of week and start minute.
   * @remarks See {@link http://localhost:3002/docs/features/pricing#api | Pricing API}.
   */
  @Get('halls/:hallId/pricing-rules')
  listPricingRules(
    @CurrentTenant() tenantScope: TenantScope,
    @Param('hallId') hallId: string,
  ): Promise<PricingRule[]> {
    return this.pricingService.listRules(tenantScope, hallId);
  }

  /**
   * `POST /api/businesses/:businessId/halls/:hallId/pricing-rules` — creates a pricing rule.
   *
   * @param tenantScope - Tenant scope resolved by `BusinessMemberGuard`.
   * @param hallId - Hall id from the route.
   * @param ruleInput - Body validated by `createPricingRuleSchema`.
   * @returns Created pricing rule with `201 Created`.
   * @throws {DomainError} `PRICING_RULE_CONFLICT` for ambiguous overlaps, `PRICING_RULE_INVALID` for domain issues.
   * @remarks See {@link http://localhost:3002/docs/features/pricing#conflicts | Pricing conflicts}.
   */
  @Post('halls/:hallId/pricing-rules')
  createPricingRule(
    @CurrentTenant() tenantScope: TenantScope,
    @Param('hallId') hallId: string,
    @Body({ schema: createPricingRuleSchema }) ruleInput: CreatePricingRuleInput,
  ): Promise<PricingRule> {
    return this.pricingService.createRule(tenantScope, hallId, ruleInput);
  }

  /**
   * `PATCH /api/businesses/:businessId/halls/:hallId/pricing-rules/:ruleId` — updates a pricing rule.
   *
   * @param tenantScope - Tenant scope resolved by `BusinessMemberGuard`.
   * @param hallId - Hall id from the route.
   * @param ruleId - Rule id from the route.
   * @param rulePatch - Body validated by `updatePricingRuleSchema`.
   * @returns Updated pricing rule.
   * @throws {DomainError} `PRICING_RULE_NOT_FOUND`, `PRICING_RULE_INVALID`, `PRICING_RULE_CONFLICT`.
   * @remarks The merged rule is validated in the service. See {@link http://localhost:3002/docs/features/pricing#conflicts | Pricing conflicts}.
   */
  @Patch('halls/:hallId/pricing-rules/:ruleId')
  updatePricingRule(
    @CurrentTenant() tenantScope: TenantScope,
    @Param('hallId') hallId: string,
    @Param('ruleId') ruleId: string,
    @Body({ schema: updatePricingRuleSchema }) rulePatch: UpdatePricingRuleInput,
  ): Promise<PricingRule> {
    return this.pricingService.updateRule(tenantScope, hallId, ruleId, rulePatch);
  }

  /**
   * `DELETE /api/businesses/:businessId/halls/:hallId/pricing-rules/:ruleId` — deletes a pricing rule.
   *
   * @param tenantScope - Tenant scope resolved by `BusinessMemberGuard`.
   * @param hallId - Hall id from the route.
   * @param ruleId - Rule id from the route.
   * @remarks Returns `204 No Content`; the fallback base tariff rule cannot be deleted (`409 PRICING_RULE_CONFLICT`). See {@link http://localhost:3002/docs/features/pricing#fallback | Fallback pricing rule}.
   */
  @Delete('halls/:hallId/pricing-rules/:ruleId')
  @HttpCode(HttpStatus.NO_CONTENT)
  async deletePricingRule(
    @CurrentTenant() tenantScope: TenantScope,
    @Param('hallId') hallId: string,
    @Param('ruleId') ruleId: string,
  ): Promise<void> {
    await this.pricingService.deleteRule(tenantScope, hallId, ruleId);
  }

  /**
   * `POST /api/businesses/:businessId/pricing/quote` — calculates the price of an interval for a hall of the tenant.
   *
   * @param tenantScope - Tenant scope resolved by `BusinessMemberGuard`.
   * @param quoteRequest - Body validated by `quoteRequestSchema`.
   * @returns `{ baseAmount, discountAmount, totalAmount, totalMinutes, segments }` with `200 OK`.
   * @throws {DomainError} `HALL_NOT_FOUND`, `INVALID_TIME_RANGE`, `BOOKING_DURATION_OUT_OF_RANGE`, `BOOKING_OUTSIDE_WORKING_HOURS`, `PRICING_RULE_MISSING`.
   * @remarks See {@link http://localhost:3002/docs/features/pricing#algorithm | Pricing algorithm}.
   */
  @Post('pricing/quote')
  @HttpCode(HttpStatus.OK)
  quote(
    @CurrentTenant() tenantScope: TenantScope,
    @Body({ schema: quoteRequestSchema }) quoteRequest: QuoteRequest,
  ): Promise<QuoteResponse> {
    return this.pricingService.quoteForAdmin(tenantScope, quoteRequest);
  }
}

/**
 * Public HTTP endpoint of pricing: quote by business slug without authentication.
 *
 * @remarks Only active halls of the business are available; `promoCode` is ignored until stage 8. See {@link http://localhost:3002/docs/features/pricing#api | Pricing API}.
 */
@Controller('public/businesses/:slug')
export class PublicPricingController {
  constructor(private readonly pricingService: PricingService) {}

  /**
   * `POST /api/public/businesses/:slug/pricing/quote` — public quote for an active hall.
   *
   * @param slug - Public business slug.
   * @param quoteRequest - Body validated by `quoteRequestSchema`.
   * @returns `{ baseAmount, discountAmount, totalAmount, totalMinutes, segments }` with `200 OK`.
   * @throws {DomainError} `BUSINESS_NOT_FOUND` for an unknown slug, `HALL_NOT_FOUND` for an unknown/inactive hall, quote validation errors.
   * @remarks Marked `@Public()`: no session cookie is required. See {@link http://localhost:3002/docs/features/pricing#api | Pricing API}.
   */
  @Public()
  @Post('pricing/quote')
  @HttpCode(HttpStatus.OK)
  quoteBySlug(
    @Param('slug') slug: string,
    @Body({ schema: quoteRequestSchema }) quoteRequest: QuoteRequest,
  ): Promise<QuoteResponse> {
    return this.pricingService.quoteForPublic(slug, quoteRequest);
  }
}
