import { roundHalfUpDivide } from '../../pricing/domain/quote';

/**
 * Discount fields of a promo code required to calculate a discount.
 *
 * @remarks See {@link http://localhost:3002/docs/features/promo-codes#discount-types | Promo code discount types}.
 */
export interface PromoCodeDiscountShape {
  readonly discountType: 'percent' | 'fixed';
  readonly discountValue: number;
}

/**
 * Promo code fields required to check whether the code can be applied to a booking.
 *
 * @remarks See {@link http://localhost:3002/docs/features/promo-codes#eligibility | Promo code eligibility}.
 */
export interface PromoCodeApplicabilityShape extends PromoCodeDiscountShape {
  readonly isActive: boolean;
  readonly validFrom: Date | null;
  readonly validTo: Date | null;
  readonly maxUses: number | null;
  readonly usedCount: number;
  readonly minBookingAmount: number | null;
}

/**
 * Promo code definition fields required to validate create/update input.
 *
 * @remarks See {@link http://localhost:3002/docs/features/promo-codes#model | Promo code model}.
 */
export interface PromoCodeDefinitionShape {
  readonly discountType: 'percent' | 'fixed';
  readonly discountValue: number;
  readonly validFrom: Date | null;
  readonly validTo: Date | null;
}

/**
 * Reason why a promo code cannot be applied to a booking.
 *
 * @remarks Mapped to a `DomainError` by `PromoCodesService`. See {@link http://localhost:3002/docs/features/promo-codes#errors | Promo code errors}.
 */
export type PromoCodeRejection =
  | {
      readonly errorCode: 'PROMO_CODE_INACTIVE';
      readonly message: string;
      readonly details?: Record<string, unknown>;
    }
  | {
      readonly errorCode: 'PROMO_CODE_EXPIRED';
      readonly message: string;
      readonly details?: Record<string, unknown>;
    }
  | {
      readonly errorCode: 'PROMO_CODE_LIMIT_REACHED';
      readonly message: string;
      readonly details?: Record<string, unknown>;
    }
  | {
      readonly errorCode: 'PROMO_CODE_MIN_AMOUNT';
      readonly message: string;
      readonly details?: Record<string, unknown>;
    };

/**
 * Normalizes a promo code to the storage form: trimmed and upper-cased.
 *
 * @param rawPromoCode - Promo code as typed by an administrator or a client.
 * @returns Normalized promo code used for uniqueness and lookups.
 * @remarks Uniqueness is enforced per business on the normalized code (`promo_codes_business_code_unique`). See {@link http://localhost:3002/docs/features/promo-codes#model | Promo code model}.
 */
export function normalizePromoCode(rawPromoCode: string): string {
  return rawPromoCode.trim().toUpperCase();
}

/**
 * Calculates the discount amount in kopecks for a base booking amount.
 *
 * @param promoCode - Discount type and value of the promo code (`percent` 1–100 or `fixed` kopecks > 0).
 * @param baseAmount - Base booking amount in kopecks (before discount).
 * @returns Discount amount in kopecks; for `percent` it is `roundHalfUp(baseAmount × percent / 100)`, for `fixed` it is `min(discountValue, baseAmount)`.
 * @remarks The discount never exceeds the base amount, so `totalAmount = baseAmount − discountAmount >= 0`. The same formula is used on reschedule without re-checking eligibility. See {@link http://localhost:3002/docs/features/promo-codes#discount-types | Promo code discount types}.
 */
export function calculatePromoDiscountAmount(
  promoCode: PromoCodeDiscountShape,
  baseAmount: number,
): number {
  if (promoCode.discountType === 'percent') {
    return Math.min(baseAmount, roundHalfUpDivide(baseAmount * promoCode.discountValue, 100));
  }
  return Math.min(promoCode.discountValue, baseAmount);
}

/**
 * Checks whether a promo code can be applied to a booking with the given base amount at the given instant.
 *
 * @param promoCode - Promo code state: activity flag, validity window `[validFrom, validTo)`, usage limit, minimum base amount.
 * @param applicability - Base booking amount in kopecks and the current instant.
 * @returns First rejection reason in check order (inactive/not started → expired → limit reached → minimum amount), or `null` when the code is applicable.
 * @remarks `validFrom` is inclusive and `validTo` is exclusive; a code that has not started yet is reported as `PROMO_CODE_INACTIVE` with `details.reason = 'not_started'`. See {@link http://localhost:3002/docs/features/promo-codes#eligibility | Promo code eligibility}.
 */
export function findPromoCodeRejection(
  promoCode: PromoCodeApplicabilityShape,
  applicability: { readonly baseAmount: number; readonly now: Date },
): PromoCodeRejection | null {
  if (!promoCode.isActive) {
    return {
      errorCode: 'PROMO_CODE_INACTIVE',
      message: 'Promo code is inactive',
      details: { reason: 'deactivated' },
    };
  }
  if (promoCode.validFrom !== null && applicability.now.getTime() < promoCode.validFrom.getTime()) {
    return {
      errorCode: 'PROMO_CODE_INACTIVE',
      message: 'Promo code is not active yet',
      details: { reason: 'not_started', validFrom: promoCode.validFrom.toISOString() },
    };
  }
  if (promoCode.validTo !== null && applicability.now.getTime() >= promoCode.validTo.getTime()) {
    return {
      errorCode: 'PROMO_CODE_EXPIRED',
      message: 'Promo code has expired',
      details: { validTo: promoCode.validTo.toISOString() },
    };
  }
  if (promoCode.maxUses !== null && promoCode.usedCount >= promoCode.maxUses) {
    return {
      errorCode: 'PROMO_CODE_LIMIT_REACHED',
      message: 'Promo code usage limit is reached',
      details: { maxUses: promoCode.maxUses },
    };
  }
  if (
    promoCode.minBookingAmount !== null &&
    applicability.baseAmount < promoCode.minBookingAmount
  ) {
    return {
      errorCode: 'PROMO_CODE_MIN_AMOUNT',
      message: 'Booking amount is below the promo code minimum',
      details: {
        minBookingAmount: promoCode.minBookingAmount,
        baseAmount: applicability.baseAmount,
      },
    };
  }
  return null;
}

/**
 * Validates a promo code definition after merging create input or an update patch with the stored row.
 *
 * @param definition - Discount type and value, optional validity window.
 * @returns Human-readable issue description, or `null` when the definition is valid.
 * @remarks Guards merged patches that Zod cannot validate on their own (for example changing only `discountValue` of a percent promo to `150`). See {@link http://localhost:3002/docs/features/promo-codes#model | Promo code model}.
 */
export function findPromoCodeDefinitionIssue(definition: PromoCodeDefinitionShape): string | null {
  if (!Number.isInteger(definition.discountValue) || definition.discountValue <= 0) {
    return 'Discount value must be a positive integer';
  }
  if (definition.discountType === 'percent' && definition.discountValue > 100) {
    return 'Percent discount must be between 1 and 100';
  }
  if (
    definition.validFrom !== null &&
    definition.validTo !== null &&
    definition.validFrom.getTime() >= definition.validTo.getTime()
  ) {
    return 'validTo must be after validFrom';
  }
  return null;
}
