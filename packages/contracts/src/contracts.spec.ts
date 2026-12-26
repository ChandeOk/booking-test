import { describe, expect, it } from 'vitest';
import {
  apiErrorSchema,
  bookingSchema,
  bookingStatusSchema,
  createAdminBookingSchema,
  createPricingRuleSchema,
  createPromoCodeSchema,
  ERROR_CODES,
  hallScheduleSchema,
  normalizePhoneInput,
  phoneSchema,
  promoCodeValueSchema,
  quoteRequestSchema,
  requestOtpSchema,
  verifyOtpSchema,
} from './index.js';

const validUuid = '00000000-0000-4000-8000-000000000001';
const startsAt = '2026-12-26T10:00:00.000Z';
const endsAt = '2026-12-26T12:00:00.000Z';

describe('common contracts', () => {
  it('accepts only normalized +7 phone numbers', () => {
    expect(phoneSchema.safeParse('+79000000001').success).toBe(true);
    expect(phoneSchema.safeParse('89000000001').success).toBe(false);
    expect(phoneSchema.safeParse('+7 900 000-00-01').success).toBe(false);
  });

  it('normalizes promo codes to upper case and trims spaces', () => {
    expect(promoCodeValueSchema.parse('  demo10 ')).toBe('DEMO10');
  });

  it('normalizes Russian phone input to +7XXXXXXXXXX', () => {
    expect(normalizePhoneInput('+7 900 000-00-01')).toBe('+79000000001');
    expect(normalizePhoneInput('8 (900) 000-00-01')).toBe('+79000000001');
    expect(normalizePhoneInput('79000000001')).toBe('+79000000001');
    expect(normalizePhoneInput('9000000001')).toBe('+79000000001');
    expect(normalizePhoneInput('+1 555 000 0000')).toBeNull();
    expect(normalizePhoneInput('12345')).toBeNull();
  });

  it('accepts raw phone input in OTP request schemas and returns a canonical phone', () => {
    expect(requestOtpSchema.parse({ phone: '8 (900) 000-00-01' })).toEqual({
      phone: '+79000000001',
    });
    expect(verifyOtpSchema.parse({ phone: '+7 900 000 00 01', code: '0000' })).toEqual({
      phone: '+79000000001',
      code: '0000',
    });
    const invalidResult = requestOtpSchema.safeParse({ phone: 'not-a-phone' });
    expect(invalidResult.success).toBe(false);
  });

  it('strips unknown keys from request DTOs (z.object policy)', () => {
    const parsedOtpRequest = requestOtpSchema.parse({
      phone: '+79000000001',
      unexpectedField: 'ignored',
    });

    expect(parsedOtpRequest).toEqual({ phone: '+79000000001' });
    expect('unexpectedField' in parsedOtpRequest).toBe(false);
  });
});

describe('error contracts', () => {
  it('lists unique error codes and accepts the API error envelope', () => {
    expect(new Set(ERROR_CODES).size).toBe(ERROR_CODES.length);
    expect(
      apiErrorSchema.parse({
        code: 'VALIDATION_FAILED',
        message: 'Request validation failed',
        details: [{ path: 'phone', message: 'Invalid phone' }],
        requestId: 'request-1',
      }).code,
    ).toBe('VALIDATION_FAILED');
  });
});

describe('booking and pricing contracts', () => {
  it('enumerates booking statuses', () => {
    expect(bookingStatusSchema.options).toEqual(['confirmed', 'completed', 'cancelled', 'no_show']);
  });

  it('rejects a booking whose end is not after its start', () => {
    const result = createAdminBookingSchema.safeParse({
      hallId: validUuid,
      startsAt: endsAt,
      endsAt: startsAt,
      clientName: 'Иван',
      clientPhone: '+79000000001',
    });

    expect(result.success).toBe(false);
  });

  it('accepts a valid admin booking request', () => {
    const result = createAdminBookingSchema.safeParse({
      hallId: validUuid,
      startsAt,
      endsAt,
      clientName: 'Иван',
      clientPhone: '+79000000001',
      promoCode: 'demo10',
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.promoCode).toBe('DEMO10');
    }
  });

  it('accepts a booking entity in the API response shape', () => {
    const now = '2026-12-26T09:00:00.000Z';
    const result = bookingSchema.safeParse({
      id: validUuid,
      businessId: validUuid,
      hallId: validUuid,
      clientUserId: null,
      clientName: 'Иван',
      clientPhone: '+79000000001',
      createdByUserId: null,
      startsAt,
      endsAt,
      status: 'confirmed',
      source: 'admin',
      baseAmount: 300_000,
      discountAmount: 0,
      totalAmount: 300_000,
      promoCodeId: null,
      version: 1,
      cancelledAt: null,
      createdAt: now,
      updatedAt: now,
    });

    expect(result.success).toBe(true);
  });

  it('rejects a quote request with an empty range', () => {
    const result = quoteRequestSchema.safeParse({
      hallId: validUuid,
      startsAt,
      endsAt: startsAt,
    });

    expect(result.success).toBe(false);
  });

  it('validates pricing rule time bounds', () => {
    expect(
      createPricingRuleSchema.safeParse({
        startsAtMinute: 600,
        endsAtMinute: 1320,
        pricePerHour: 150_000,
      }).success,
    ).toBe(true);
    expect(
      createPricingRuleSchema.safeParse({
        startsAtMinute: 1320,
        endsAtMinute: 600,
        pricePerHour: 150_000,
      }).success,
    ).toBe(false);
  });
});

describe('hall schedule contract', () => {
  const workingScheduleDays = [1, 2, 3, 4, 5, 6, 7].map((dayOfWeek) => ({
    dayOfWeek,
    isWorking: true,
    opensAtMinute: 600,
    closesAtMinute: 1320,
  }));

  it('accepts 7 distinct weekdays with valid working hours', () => {
    expect(hallScheduleSchema.safeParse({ days: workingScheduleDays }).success).toBe(true);
  });

  it('rejects duplicate weekdays', () => {
    const duplicatedDays = workingScheduleDays.map((scheduleDay) => ({
      ...scheduleDay,
      dayOfWeek: 1,
    }));

    expect(hallScheduleSchema.safeParse({ days: duplicatedDays }).success).toBe(false);
  });

  it('rejects a working day with closesAtMinute <= opensAtMinute', () => {
    const invalidDays = workingScheduleDays.map((scheduleDay, index) => {
      if (index !== 0) {
        return scheduleDay;
      }
      return { ...scheduleDay, opensAtMinute: 1320, closesAtMinute: 600 };
    });

    expect(hallScheduleSchema.safeParse({ days: invalidDays }).success).toBe(false);
  });

  it('ignores times of a non-working day', () => {
    const daysWithDayOff = workingScheduleDays.map((scheduleDay, index) => {
      if (index !== 0) {
        return scheduleDay;
      }
      return { ...scheduleDay, isWorking: false, opensAtMinute: 0, closesAtMinute: 0 };
    });

    expect(hallScheduleSchema.safeParse({ days: daysWithDayOff }).success).toBe(true);
  });
});

describe('promo code contract', () => {
  it('rejects a percent discount above 100', () => {
    const result = createPromoCodeSchema.safeParse({
      code: 'DEMO10',
      discountType: 'percent',
      discountValue: 150,
    });

    expect(result.success).toBe(false);
  });

  it('accepts a fixed discount and normalizes the code', () => {
    const result = createPromoCodeSchema.safeParse({
      code: ' minus500 ',
      discountType: 'fixed',
      discountValue: 50_000,
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.code).toBe('MINUS500');
    }
  });
});
