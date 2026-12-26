import {
  type CreatePromoCodeInput,
  createPromoCodeSchema,
  type PromoCode,
  type UpdatePromoCodeInput,
  updatePromoCodeSchema,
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
import { AuthGuard } from '../auth/guards/auth.guard';
import { BusinessMemberGuard } from '../auth/guards/business-member.guard';
import { PromoCodesService } from './promo-codes.service';

/**
 * Admin HTTP endpoints of promo codes under `/api/businesses/:businessId/promo-codes`.
 *
 * @remarks Every route requires a session and business membership (`AuthGuard` + `BusinessMemberGuard`); both `owner`
 * and `admin` manage promo codes. A foreign business id is reported as `404 BUSINESS_NOT_FOUND`; a malformed or
 * foreign promo code id is reported as `422 PROMO_CODE_NOT_FOUND` (all `PROMO_CODE_*` codes map to 422, duplicate code
 * is `409 PROMO_CODE_TAKEN`).
 * See {@link http://localhost:3002/docs/features/promo-codes#api | Promo code API}.
 */
@Controller('businesses/:businessId/promo-codes')
@UseGuards(AuthGuard, BusinessMemberGuard)
export class PromoCodesController {
  constructor(private readonly promoCodesService: PromoCodesService) {}

  /**
   * `GET /api/businesses/:businessId/promo-codes` — lists promo codes of the business.
   *
   * @param tenantScope - Tenant scope resolved by `BusinessMemberGuard`.
   * @returns Promo codes ordered by creation instant descending, including deactivated ones.
   * @remarks See {@link http://localhost:3002/docs/features/promo-codes#api | Promo code API}.
   */
  @Get()
  listPromoCodes(@CurrentTenant() tenantScope: TenantScope): Promise<PromoCode[]> {
    return this.promoCodesService.listPromoCodes(tenantScope);
  }

  /**
   * `POST /api/businesses/:businessId/promo-codes` — creates a promo code.
   *
   * @param tenantScope - Tenant scope resolved by `BusinessMemberGuard`.
   * @param promoCodeInput - Body validated by `createPromoCodeSchema`.
   * @returns Created promo code with `201 Created`.
   * @throws {DomainError} `PROMO_CODE_TAKEN` (409) for a duplicate code, `PROMO_CODE_INVALID` (422) for an inconsistent definition.
   * @remarks The code is normalized (trim + upper-case) and unique within the business. See {@link http://localhost:3002/docs/features/promo-codes#api | Promo code API}.
   */
  @Post()
  createPromoCode(
    @CurrentTenant() tenantScope: TenantScope,
    @Body({ schema: createPromoCodeSchema }) promoCodeInput: CreatePromoCodeInput,
  ): Promise<PromoCode> {
    return this.promoCodesService.createPromoCode(tenantScope, promoCodeInput);
  }

  /**
   * `PATCH /api/businesses/:businessId/promo-codes/:promoCodeId` — updates a promo code.
   *
   * @param tenantScope - Tenant scope resolved by `BusinessMemberGuard`.
   * @param promoCodeId - Promo code id from the route.
   * @param promoCodePatch - Body validated by `updatePromoCodeSchema`.
   * @returns Updated promo code entity.
   * @throws {DomainError} `PROMO_CODE_NOT_FOUND` (422), `PROMO_CODE_TAKEN` (409), `PROMO_CODE_INVALID` (422) for an inconsistent merged definition.
   * @remarks See {@link http://localhost:3002/docs/features/promo-codes#api | Promo code API}.
   */
  @Patch(':promoCodeId')
  updatePromoCode(
    @CurrentTenant() tenantScope: TenantScope,
    @Param('promoCodeId') promoCodeId: string,
    @Body({ schema: updatePromoCodeSchema }) promoCodePatch: UpdatePromoCodeInput,
  ): Promise<PromoCode> {
    return this.promoCodesService.updatePromoCode(tenantScope, promoCodeId, promoCodePatch);
  }

  /**
   * `DELETE /api/businesses/:businessId/promo-codes/:promoCodeId` — soft-deactivates a promo code.
   *
   * @param tenantScope - Tenant scope resolved by `BusinessMemberGuard`.
   * @param promoCodeId - Promo code id from the route.
   * @returns `204 No Content`.
   * @throws {DomainError} `PROMO_CODE_NOT_FOUND` (422) for a malformed or foreign id.
   * @remarks Sets `is_active = false`; the code row, its redemptions and linked bookings are kept. See {@link http://localhost:3002/docs/features/promo-codes#api | Promo code API}.
   */
  @Delete(':promoCodeId')
  @HttpCode(HttpStatus.NO_CONTENT)
  async deactivatePromoCode(
    @CurrentTenant() tenantScope: TenantScope,
    @Param('promoCodeId') promoCodeId: string,
  ): Promise<void> {
    await this.promoCodesService.deactivatePromoCode(tenantScope, promoCodeId);
  }
}
