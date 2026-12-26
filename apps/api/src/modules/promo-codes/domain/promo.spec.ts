import { describe, expect, it } from 'vitest';
import {
  calculatePromoDiscountAmount,
  findPromoCodeDefinitionIssue,
  findPromoCodeRejection,
  normalizePromoCode,
  type PromoCodeApplicabilityShape,
} from './promo';

const now = new Date('2026-12-26T12:00:00.000Z');

function buildPromoCode(
  overrides: Partial<PromoCodeApplicabilityShape> = {},
): PromoCodeApplicabilityShape {
  return {
    discountType: 'percent',
    discountValue: 10,
    isActive: true,
    validFrom: null,
    validTo: null,
    maxUses: null,
    usedCount: 0,
    minBookingAmount: null,
    ...overrides,
  };
}

describe('normalizePromoCode', () => {
  it('trims spaces and converts the code to upper case', () => {
    expect(normalizePromoCode('  demo10 ')).toBe('DEMO10');
  });
});

describe('calculatePromoDiscountAmount', () => {
  it('calculates a percent discount with half-up rounding', () => {
    expect(
      calculatePromoDiscountAmount({ discountType: 'percent', discountValue: 10 }, 150_000),
    ).toBe(15_000);
    expect(
      calculatePromoDiscountAmount({ discountType: 'percent', discountValue: 7 }, 123_45),
    ).toBe(864);
    expect(
      calculatePromoDiscountAmount({ discountType: 'percent', discountValue: 5 }, 123_50),
    ).toBe(618);
    expect(calculatePromoDiscountAmount({ discountType: 'percent', discountValue: 5 }, 50)).toBe(3);
    expect(calculatePromoDiscountAmount({ discountType: 'percent', discountValue: 1 }, 10)).toBe(0);
  });

  it('caps a 100 percent discount at the base amount so the total is zero', () => {
    const discountAmount = calculatePromoDiscountAmount(
      { discountType: 'percent', discountValue: 100 },
      150_000,
    );
    expect(discountAmount).toBe(150_000);
    expect(150_000 - discountAmount).toBe(0);
  });

  it('calculates a fixed discount capped at the base amount', () => {
    expect(
      calculatePromoDiscountAmount({ discountType: 'fixed', discountValue: 30_000 }, 150_000),
    ).toBe(30_000);
    const discountAboveBase = calculatePromoDiscountAmount(
      { discountType: 'fixed', discountValue: 200_000 },
      150_000,
    );
    expect(discountAboveBase).toBe(150_000);
    expect(150_000 - discountAboveBase).toBe(0);
    expect(calculatePromoDiscountAmount({ discountType: 'fixed', discountValue: 30_000 }, 0)).toBe(
      0,
    );
  });

  it('recalculates the discount for a new base amount on reschedule with the same promo code', () => {
    expect(
      calculatePromoDiscountAmount({ discountType: 'percent', discountValue: 10 }, 200_000),
    ).toBe(20_000);
    expect(
      calculatePromoDiscountAmount({ discountType: 'fixed', discountValue: 30_000 }, 20_000),
    ).toBe(20_000);
  });
});

describe('findPromoCodeRejection', () => {
  it('accepts an active promo code within its validity window and limits', () => {
    const promoCode = buildPromoCode({
      validFrom: new Date('2026-12-01T00:00:00.000Z'),
      validTo: new Date('2027-01-01T00:00:00.000Z'),
      maxUses: 10,
      usedCount: 9,
      minBookingAmount: 150_000,
    });
    expect(findPromoCodeRejection(promoCode, { baseAmount: 150_000, now })).toBeNull();
    expect(
      findPromoCodeRejection(
        buildPromoCode({ validFrom: now, validTo: new Date(now.getTime() + 1) }),
        { baseAmount: 0, now },
      ),
    ).toBeNull();
  });

  it('rejects a deactivated promo code', () => {
    expect(
      findPromoCodeRejection(buildPromoCode({ isActive: false }), { baseAmount: 150_000, now }),
    ).toEqual({
      errorCode: 'PROMO_CODE_INACTIVE',
      message: 'Promo code is inactive',
      details: { reason: 'deactivated' },
    });
  });

  it('rejects a promo code whose validity has not started yet as inactive', () => {
    const promoCode = buildPromoCode({ validFrom: new Date('2026-12-27T00:00:00.000Z') });
    expect(findPromoCodeRejection(promoCode, { baseAmount: 150_000, now })).toEqual({
      errorCode: 'PROMO_CODE_INACTIVE',
      message: 'Promo code is not active yet',
      details: { reason: 'not_started', validFrom: '2026-12-27T00:00:00.000Z' },
    });
  });

  it('rejects an expired promo code at the exclusive validTo boundary', () => {
    const promoCode = buildPromoCode({ validTo: now });
    expect(findPromoCodeRejection(promoCode, { baseAmount: 150_000, now })).toEqual({
      errorCode: 'PROMO_CODE_EXPIRED',
      message: 'Promo code has expired',
      details: { validTo: now.toISOString() },
    });
  });

  it('rejects a promo code whose usage limit is reached and allows reuse after release', () => {
    const exhaustedPromoCode = buildPromoCode({ maxUses: 2, usedCount: 2 });
    expect(findPromoCodeRejection(exhaustedPromoCode, { baseAmount: 150_000, now })).toEqual({
      errorCode: 'PROMO_CODE_LIMIT_REACHED',
      message: 'Promo code usage limit is reached',
      details: { maxUses: 2 },
    });
    expect(
      findPromoCodeRejection(buildPromoCode({ maxUses: 2, usedCount: 1 }), {
        baseAmount: 150_000,
        now,
      }),
    ).toBeNull();
  });

  it('rejects a booking below the minimum base amount', () => {
    const promoCode = buildPromoCode({ minBookingAmount: 200_000 });
    expect(findPromoCodeRejection(promoCode, { baseAmount: 150_000, now })).toEqual({
      errorCode: 'PROMO_CODE_MIN_AMOUNT',
      message: 'Booking amount is below the promo code minimum',
      details: { minBookingAmount: 200_000, baseAmount: 150_000 },
    });
    expect(findPromoCodeRejection(promoCode, { baseAmount: 200_000, now })).toBeNull();
  });

  it('checks inactivity before expiry and minimum amount', () => {
    const promoCode = buildPromoCode({
      isActive: false,
      validTo: new Date('2026-01-01T00:00:00.000Z'),
      minBookingAmount: 999_999,
    });
    expect(findPromoCodeRejection(promoCode, { baseAmount: 1, now })?.errorCode).toBe(
      'PROMO_CODE_INACTIVE',
    );
  });
});

describe('findPromoCodeDefinitionIssue', () => {
  it('validates percent range, positive value and validity window', () => {
    expect(
      findPromoCodeDefinitionIssue({
        discountType: 'percent',
        discountValue: 0,
        validFrom: null,
        validTo: null,
      }),
    ).not.toBeNull();
    expect(
      findPromoCodeDefinitionIssue({
        discountType: 'percent',
        discountValue: 101,
        validFrom: null,
        validTo: null,
      }),
    ).not.toBeNull();
    expect(
      findPromoCodeDefinitionIssue({
        discountType: 'fixed',
        discountValue: 150,
        validFrom: null,
        validTo: null,
      }),
    ).toBeNull();
    expect(
      findPromoCodeDefinitionIssue({
        discountType: 'percent',
        discountValue: 100,
        validFrom: new Date('2026-12-26T00:00:00.000Z'),
        validTo: new Date('2026-12-26T00:00:00.000Z'),
      }),
    ).not.toBeNull();
    expect(
      findPromoCodeDefinitionIssue({
        discountType: 'percent',
        discountValue: 100,
        validFrom: new Date('2026-12-26T00:00:00.000Z'),
        validTo: new Date('2026-12-27T00:00:00.000Z'),
      }),
    ).toBeNull();
  });
});
