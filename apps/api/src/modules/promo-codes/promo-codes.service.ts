import {
  type CreatePromoCodeInput,
  type PromoCode,
  type UpdatePromoCodeInput,
  uuidSchema,
} from '@booking/contracts';
import { Injectable } from '@nestjs/common';
import { DomainError } from '../../common/errors/domain-error';
import type { TenantScope } from '../../common/tenant/tenant-scope';
import type { PromoCodeRow } from '../../database/schema';
import {
  calculatePromoDiscountAmount,
  findPromoCodeDefinitionIssue,
  findPromoCodeRejection,
  normalizePromoCode,
} from './domain/promo';
import { PromoCodesRepository } from './promo-codes.repository';

function mergeNullablePromoDate(
  patchValue: string | null | undefined,
  existingValue: Date | null,
): Date | null {
  if (patchValue === undefined) {
    return existingValue;
  }
  if (patchValue === null) {
    return null;
  }
  return new Date(patchValue);
}

/**
 * Promo code resolved and validated for a quote or a new booking.
 *
 * @remarks Amounts are in kopecks; `totalAmount = baseAmount − discountAmount >= 0`. See {@link http://localhost:3002/docs/features/promo-codes#eligibility | Promo code eligibility}.
 */
export interface AppliedPromoCode {
  readonly promoCodeRow: PromoCodeRow;
  readonly discountAmount: number;
  readonly totalAmount: number;
}

/**
 * Maps a promo code row to the API entity with ISO timestamps.
 *
 * @param promoCodeRow - Row of the `promo_codes` table.
 * @returns Promo code entity returned by the admin API.
 * @remarks See {@link http://localhost:3002/docs/features/promo-codes#model | Promo code model}.
 */
export function mapPromoCodeRow(promoCodeRow: PromoCodeRow): PromoCode {
  return {
    id: promoCodeRow.id,
    businessId: promoCodeRow.businessId,
    code: promoCodeRow.code,
    discountType: promoCodeRow.discountType,
    discountValue: promoCodeRow.discountValue,
    validFrom: promoCodeRow.validFrom === null ? null : promoCodeRow.validFrom.toISOString(),
    validTo: promoCodeRow.validTo === null ? null : promoCodeRow.validTo.toISOString(),
    maxUses: promoCodeRow.maxUses,
    usedCount: promoCodeRow.usedCount,
    minBookingAmount: promoCodeRow.minBookingAmount,
    isActive: promoCodeRow.isActive,
    createdAt: promoCodeRow.createdAt.toISOString(),
    updatedAt: promoCodeRow.updatedAt.toISOString(),
  };
}

/**
 * Promo code use cases: admin CRUD (create, update, soft deactivate) and promo code resolution for quotes and bookings.
 *
 * @remarks Promo codes are managed by both `owner` and `admin` members of the business. `DELETE` is a soft deactivation
 * (`is_active = false`) so redemption history and linked bookings are preserved. Quote and booking creation validate the
 * code with the same pure domain rules (`findPromoCodeRejection`) and return `PROMO_CODE_*` errors; rescheduling a booking
 * with a promo code recalculates the discount without re-checking eligibility. See
 * {@link http://localhost:3002/docs/features/promo-codes | Promo codes}.
 */
@Injectable()
export class PromoCodesService {
  constructor(private readonly promoCodesRepository: PromoCodesRepository) {}

  /**
   * Lists promo codes of the current business.
   *
   * @param tenantScope - Tenant scope resolved by `BusinessMemberGuard`.
   * @returns Promo codes of the business ordered by creation instant descending.
   * @remarks See {@link http://localhost:3002/docs/features/promo-codes#api | Promo code API}.
   */
  async listPromoCodes(tenantScope: TenantScope): Promise<PromoCode[]> {
    const promoCodeRows = await this.promoCodesRepository.listByBusiness(tenantScope.businessId);
    return promoCodeRows.map(mapPromoCodeRow);
  }

  /**
   * Creates a promo code in the current business after normalization, uniqueness and definition checks.
   *
   * @param tenantScope - Tenant scope resolved by `BusinessMemberGuard`.
   * @param promoCodeInput - Validated `createPromoCodeSchema` body.
   * @returns Created promo code entity with `usedCount: 0`.
   * @throws {DomainError} `PROMO_CODE_TAKEN` (409) when the normalized code already exists in the business, `PROMO_CODE_INVALID` (422) when the definition is inconsistent.
   * @remarks The code is normalized to trimmed upper-case before the uniqueness check. See {@link http://localhost:3002/docs/features/promo-codes#api | Promo code API}.
   */
  async createPromoCode(
    tenantScope: TenantScope,
    promoCodeInput: CreatePromoCodeInput,
  ): Promise<PromoCode> {
    const normalizedCode = normalizePromoCode(promoCodeInput.code);
    const validFrom =
      promoCodeInput.validFrom === undefined || promoCodeInput.validFrom === null
        ? null
        : new Date(promoCodeInput.validFrom);
    const validTo =
      promoCodeInput.validTo === undefined || promoCodeInput.validTo === null
        ? null
        : new Date(promoCodeInput.validTo);
    const definitionIssue = findPromoCodeDefinitionIssue({
      discountType: promoCodeInput.discountType,
      discountValue: promoCodeInput.discountValue,
      validFrom,
      validTo,
    });
    if (definitionIssue !== null) {
      throw new DomainError('PROMO_CODE_INVALID', definitionIssue);
    }

    const existingPromoCode = await this.promoCodesRepository.findByCode(
      tenantScope.businessId,
      normalizedCode,
    );
    if (existingPromoCode !== undefined) {
      throw new DomainError('PROMO_CODE_TAKEN', 'Promo code is already used in this business', {
        code: normalizedCode,
      });
    }

    const createdPromoCode = await this.promoCodesRepository.create({
      businessId: tenantScope.businessId,
      code: normalizedCode,
      discountType: promoCodeInput.discountType,
      discountValue: promoCodeInput.discountValue,
      validFrom,
      validTo,
      maxUses: promoCodeInput.maxUses ?? null,
      minBookingAmount: promoCodeInput.minBookingAmount ?? null,
      isActive: promoCodeInput.isActive ?? true,
    });
    return mapPromoCodeRow(createdPromoCode);
  }

  /**
   * Updates a promo code after merging the patch with the stored row and re-validating the merged definition.
   *
   * @param tenantScope - Tenant scope resolved by `BusinessMemberGuard`.
   * @param promoCodeId - Promo code id from the route.
   * @param promoCodePatch - Validated `updatePromoCodeSchema` patch; omitted fields keep their values.
   * @returns Updated promo code entity; `usedCount` is never changed by the patch.
   * @throws {DomainError} `PROMO_CODE_NOT_FOUND` (422) for a malformed or foreign id, `PROMO_CODE_TAKEN` (409) when the new code is already used in the business, `PROMO_CODE_INVALID` (422) when the merged definition is inconsistent (for example percent above 100 or `validTo <= validFrom`).
   * @remarks See {@link http://localhost:3002/docs/features/promo-codes#api | Promo code API}.
   */
  async updatePromoCode(
    tenantScope: TenantScope,
    promoCodeId: string,
    promoCodePatch: UpdatePromoCodeInput,
  ): Promise<PromoCode> {
    const existingPromoCode = await this.findPromoCodeRowOrThrow(tenantScope, promoCodeId);
    const mergedCode =
      promoCodePatch.code !== undefined
        ? normalizePromoCode(promoCodePatch.code)
        : existingPromoCode.code;
    const mergedDiscountType = promoCodePatch.discountType ?? existingPromoCode.discountType;
    const mergedDiscountValue = promoCodePatch.discountValue ?? existingPromoCode.discountValue;
    const mergedValidFrom = mergeNullablePromoDate(
      promoCodePatch.validFrom,
      existingPromoCode.validFrom,
    );
    const mergedValidTo = mergeNullablePromoDate(promoCodePatch.validTo, existingPromoCode.validTo);
    const definitionIssue = findPromoCodeDefinitionIssue({
      discountType: mergedDiscountType,
      discountValue: mergedDiscountValue,
      validFrom: mergedValidFrom,
      validTo: mergedValidTo,
    });
    if (definitionIssue !== null) {
      throw new DomainError('PROMO_CODE_INVALID', definitionIssue);
    }

    if (mergedCode !== existingPromoCode.code) {
      const promoCodeWithSameCode = await this.promoCodesRepository.findByCode(
        tenantScope.businessId,
        mergedCode,
      );
      if (
        promoCodeWithSameCode !== undefined &&
        promoCodeWithSameCode.id !== existingPromoCode.id
      ) {
        throw new DomainError('PROMO_CODE_TAKEN', 'Promo code is already used in this business', {
          code: mergedCode,
        });
      }
    }

    const updatedPromoCode = await this.promoCodesRepository.updateById(
      tenantScope.businessId,
      existingPromoCode.id,
      {
        code: mergedCode,
        discountType: mergedDiscountType,
        discountValue: mergedDiscountValue,
        validFrom: mergedValidFrom,
        validTo: mergedValidTo,
        maxUses:
          promoCodePatch.maxUses !== undefined ? promoCodePatch.maxUses : existingPromoCode.maxUses,
        minBookingAmount:
          promoCodePatch.minBookingAmount !== undefined
            ? promoCodePatch.minBookingAmount
            : existingPromoCode.minBookingAmount,
        isActive: promoCodePatch.isActive ?? existingPromoCode.isActive,
      },
    );
    if (updatedPromoCode === undefined) {
      throw new DomainError('PROMO_CODE_NOT_FOUND', 'Promo code not found');
    }
    return mapPromoCodeRow(updatedPromoCode);
  }

  /**
   * Soft-deactivates a promo code (`is_active = false`); the code row and its redemption history are kept.
   *
   * @param tenantScope - Tenant scope resolved by `BusinessMemberGuard`.
   * @param promoCodeId - Promo code id from the route.
   * @throws {DomainError} `PROMO_CODE_NOT_FOUND` (422) for a malformed or foreign id.
   * @remarks Deactivated codes are rejected with `PROMO_CODE_INACTIVE` on new quotes and bookings; existing bookings keep their discount on reschedule. The code can be activated again via `PATCH`. See {@link http://localhost:3002/docs/features/promo-codes#api | Promo code API}.
   */
  async deactivatePromoCode(tenantScope: TenantScope, promoCodeId: string): Promise<void> {
    const existingPromoCode = await this.findPromoCodeRowOrThrow(tenantScope, promoCodeId);
    if (!existingPromoCode.isActive) {
      return;
    }
    await this.promoCodesRepository.updateById(tenantScope.businessId, existingPromoCode.id, {
      code: existingPromoCode.code,
      discountType: existingPromoCode.discountType,
      discountValue: existingPromoCode.discountValue,
      validFrom: existingPromoCode.validFrom,
      validTo: existingPromoCode.validTo,
      maxUses: existingPromoCode.maxUses,
      minBookingAmount: existingPromoCode.minBookingAmount,
      isActive: false,
    });
  }

  /**
   * Resolves a promo code for a quote or a new booking and calculates the discount.
   *
   * @param resolveInput - Business id, raw promo code, base amount in kopecks and optional current instant.
   * @returns Promo code row, discount amount and total amount (`baseAmount − discountAmount`).
   * @throws {DomainError} `PROMO_CODE_NOT_FOUND`, `PROMO_CODE_INACTIVE`, `PROMO_CODE_EXPIRED`, `PROMO_CODE_LIMIT_REACHED`, `PROMO_CODE_MIN_AMOUNT` (all 422).
   * @remarks The code is looked up by normalized value within the business and checked in order: active → validity window `[validFrom, validTo)` → usage limit → minimum base amount. See {@link http://localhost:3002/docs/features/promo-codes#eligibility | Promo code eligibility}.
   */
  async resolvePromoCode(resolveInput: {
    readonly businessId: string;
    readonly promoCode: string;
    readonly baseAmount: number;
    readonly now?: Date;
  }): Promise<AppliedPromoCode> {
    const normalizedCode = normalizePromoCode(resolveInput.promoCode);
    const promoCodeRow = await this.promoCodesRepository.findByCode(
      resolveInput.businessId,
      normalizedCode,
    );
    if (promoCodeRow === undefined) {
      throw new DomainError('PROMO_CODE_NOT_FOUND', 'Promo code not found', {
        promoCode: normalizedCode,
      });
    }
    const rejection = findPromoCodeRejection(promoCodeRow, {
      baseAmount: resolveInput.baseAmount,
      now: resolveInput.now ?? new Date(),
    });
    if (rejection !== null) {
      throw new DomainError(rejection.errorCode, rejection.message, rejection.details);
    }
    const discountAmount = calculatePromoDiscountAmount(promoCodeRow, resolveInput.baseAmount);
    return {
      promoCodeRow,
      discountAmount,
      totalAmount: resolveInput.baseAmount - discountAmount,
    };
  }

  /**
   * Loads the promo code already attached to a booking for reschedule recalculation.
   *
   * @param businessId - Business id from the tenant scope.
   * @param promoCodeId - `bookings.promo_code_id` value or `null`.
   * @returns Promo code row (even if inactive, expired or exhausted) or `null` when the booking has no promo code or the row is missing.
   * @remarks Reschedule recalculates the discount with the same promo code without re-checking expiry, limit, activity or minimum amount. See {@link http://localhost:3002/docs/features/promo-codes#reschedule | Promo code reschedule policy}.
   */
  async findLockedPromoCodeRow(
    businessId: string,
    promoCodeId: string | null,
  ): Promise<PromoCodeRow | null> {
    if (promoCodeId === null) {
      return null;
    }
    const promoCodeRow = await this.promoCodesRepository.findById(businessId, promoCodeId);
    return promoCodeRow ?? null;
  }

  private async findPromoCodeRowOrThrow(
    tenantScope: TenantScope,
    promoCodeId: string,
  ): Promise<PromoCodeRow> {
    const parsedPromoCodeId = uuidSchema.safeParse(promoCodeId);
    if (!parsedPromoCodeId.success) {
      throw new DomainError('PROMO_CODE_NOT_FOUND', 'Promo code not found');
    }
    const promoCodeRow = await this.promoCodesRepository.findById(
      tenantScope.businessId,
      parsedPromoCodeId.data,
    );
    if (promoCodeRow === undefined) {
      throw new DomainError('PROMO_CODE_NOT_FOUND', 'Promo code not found');
    }
    return promoCodeRow;
  }
}
