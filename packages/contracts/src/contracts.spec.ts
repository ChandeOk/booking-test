import { describe, expect, it } from 'vitest';
import {
  apiErrorSchema,
  bookingSchema,
  bookingStatusSchema,
  bookingsListQuerySchema,
  businessSlugSchema,
  clientBookingSchema,
  createAdminBookingSchema,
  createDefaultHallSchedule,
  createPricingRuleSchema,
  createPromoCodeSchema,
  ERROR_CODES,
  generateBusinessSlugFromName,
  getUncoveredPricingIntervals,
  hallScheduleSchema,
  idempotencyKeySchema,
  isReservedBusinessSlug,
  myBookingsQuerySchema,
  normalizeBusinessSlug,
  normalizePhoneInput,
  phoneSchema,
  pricingRuleSchema,
  promoCodeValueSchema,
  publicBusinessSchema,
  quoteRequestSchema,
  RESERVED_BUSINESS_SLUGS,
  requestOtpSchema,
  verifyOtpSchema,
  webhookDeliveriesQuerySchema,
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

describe('business slug contract', () => {
  it('normalizes raw slug input to lowercase latin with single hyphens', () => {
    expect(normalizeBusinessSlug('  Зал Победы!  ')).toBe('zal-pobedy');
    expect(normalizeBusinessSlug('Loft__Hall 2026')).toBe('loft-hall-2026');
    expect(normalizeBusinessSlug('---demo---studio---')).toBe('demo-studio');
    expect(normalizeBusinessSlug('!!!')).toBe('');
  });

  it('cuts a too long slug to 40 characters without a trailing hyphen', () => {
    const longSlug = normalizeBusinessSlug(`${'a'.repeat(39)} bbb`);
    expect(longSlug).toHaveLength(39);
    expect(longSlug.endsWith('-')).toBe(false);
  });

  it('generates a readable slug from a Russian business name', () => {
    expect(generateBusinessSlugFromName('Студия «Ёжик и Щука»')).toBe('studiya-ezhik-i-shchuka');
    expect(generateBusinessSlugFromName('Demo Studio')).toBe('demo-studio');
    expect(generateBusinessSlugFromName('??')).toBe('');
  });

  it('treats reserved route words as reserved slugs', () => {
    expect(isReservedBusinessSlug(' Admin ')).toBe(true);
    expect(isReservedBusinessSlug('book')).toBe(true);
    expect(isReservedBusinessSlug('demo-studio')).toBe(false);
    expect(RESERVED_BUSINESS_SLUGS).toContain('onboarding');
  });

  it('validates slugs: length, alphabet, hyphen placement and reserved words', () => {
    expect(businessSlugSchema.parse('  Demo-Studio ')).toBe('demo-studio');
    expect(businessSlugSchema.safeParse('ab').success).toBe(false);
    expect(businessSlugSchema.safeParse('a'.repeat(41)).success).toBe(false);
    expect(businessSlugSchema.safeParse('demo--studio').success).toBe(false);
    expect(businessSlugSchema.safeParse('-demo').success).toBe(false);
    expect(businessSlugSchema.safeParse('demo_studio').success).toBe(false);
    expect(businessSlugSchema.safeParse('зал-победы').success).toBe(false);
    expect(businessSlugSchema.safeParse('admin').success).toBe(false);
  });
});

describe('default hall schedule', () => {
  it('marks all 7 weekdays as working from 10:00 to 22:00', () => {
    const defaultSchedule = createDefaultHallSchedule();
    expect(defaultSchedule.days.map((scheduleDay) => scheduleDay.dayOfWeek)).toEqual([
      1, 2, 3, 4, 5, 6, 7,
    ]);
    expect(
      defaultSchedule.days.every(
        (scheduleDay) =>
          scheduleDay.isWorking &&
          scheduleDay.opensAtMinute === 600 &&
          scheduleDay.closesAtMinute === 1320,
      ),
    ).toBe(true);
    expect(hallScheduleSchema.safeParse(defaultSchedule).success).toBe(true);
  });
});

describe('pricing rule contract helpers', () => {
  const fallbackRule = {
    dayOfWeek: null,
    startsAtMinute: 0,
    endsAtMinute: 1440,
    durationFromMinutes: 0,
  };

  it('allows a zero hourly rate and rejects a negative one', () => {
    const freeRuleResult = createPricingRuleSchema.safeParse({
      dayOfWeek: 1,
      startsAtMinute: 600,
      endsAtMinute: 720,
      pricePerHour: 0,
    });
    expect(freeRuleResult.success).toBe(true);

    const negativePriceResult = createPricingRuleSchema.safeParse({
      dayOfWeek: 1,
      startsAtMinute: 600,
      endsAtMinute: 720,
      pricePerHour: -1,
    });
    expect(negativePriceResult.success).toBe(false);
  });

  it('accepts a pricing rule entity with the isFallback marker', () => {
    const parsedRule = pricingRuleSchema.safeParse({
      id: validUuid,
      businessId: validUuid,
      hallId: validUuid,
      dayOfWeek: null,
      startsAtMinute: 0,
      endsAtMinute: 1440,
      durationFromMinutes: 0,
      pricePerHour: 0,
      isFallback: true,
      createdAt: startsAt,
      updatedAt: endsAt,
    });
    expect(parsedRule.success).toBe(true);
    expect(
      pricingRuleSchema.safeParse({
        id: validUuid,
        businessId: validUuid,
        hallId: validUuid,
        dayOfWeek: null,
        startsAtMinute: 0,
        endsAtMinute: 1440,
        durationFromMinutes: 0,
        pricePerHour: 0,
        createdAt: startsAt,
        updatedAt: endsAt,
      }).success,
    ).toBe(false);
  });

  it('reports no uncovered intervals when the fallback rule covers all days', () => {
    expect(getUncoveredPricingIntervals([fallbackRule])).toEqual([]);
  });

  it('finds uncovered intervals after narrowing the fallback rule', () => {
    const narrowedFallback = {
      dayOfWeek: null,
      startsAtMinute: 600,
      endsAtMinute: 1320,
      durationFromMinutes: 0,
    };
    expect(getUncoveredPricingIntervals([narrowedFallback])).toHaveLength(14);
    expect(getUncoveredPricingIntervals([narrowedFallback]).slice(0, 2)).toEqual([
      { dayOfWeek: 1, startsAtMinute: 0, endsAtMinute: 600 },
      { dayOfWeek: 1, startsAtMinute: 1320, endsAtMinute: 1440 },
    ]);
  });

  it('merges overlapping day rules and ignores long-booking thresholds for coverage', () => {
    const rules = [
      { dayOfWeek: null, startsAtMinute: 0, endsAtMinute: 600, durationFromMinutes: 0 },
      { dayOfWeek: 1, startsAtMinute: 600, endsAtMinute: 1320, durationFromMinutes: 0 },
      { dayOfWeek: 1, startsAtMinute: 1320, endsAtMinute: 1440, durationFromMinutes: 0 },
      { dayOfWeek: 2, startsAtMinute: 0, endsAtMinute: 1440, durationFromMinutes: 180 },
    ];
    const uncoveredIntervals = getUncoveredPricingIntervals(rules);
    expect(uncoveredIntervals.filter((interval) => interval.dayOfWeek === 1)).toEqual([]);
    expect(uncoveredIntervals.filter((interval) => interval.dayOfWeek === 2)).toEqual([
      { dayOfWeek: 2, startsAtMinute: 600, endsAtMinute: 1440 },
    ]);
    expect(uncoveredIntervals).toHaveLength(6);
  });
});

describe('bookings list query contract', () => {
  it('accepts a range with an optional hall filter', () => {
    const withoutHall = bookingsListQuerySchema.safeParse({ from: startsAt, to: endsAt });
    expect(withoutHall.success).toBe(true);
    const withHall = bookingsListQuerySchema.safeParse({
      from: startsAt,
      to: endsAt,
      hallId: validUuid,
    });
    expect(withHall.success).toBe(true);
  });

  it('rejects an empty or inverted range', () => {
    expect(bookingsListQuerySchema.safeParse({ from: startsAt, to: startsAt }).success).toBe(false);
    expect(bookingsListQuerySchema.safeParse({ from: endsAt, to: startsAt }).success).toBe(false);
  });
});

describe('public and client booking contracts', () => {
  it('accepts a public business profile with active hall schedules and base rates', () => {
    const result = publicBusinessSchema.safeParse({
      name: 'Demo Studio',
      slug: 'demo-studio',
      timezone: 'Europe/Moscow',
      halls: [
        {
          id: validUuid,
          name: 'Большой зал',
          description: null,
          capacity: 40,
          baseHourlyRate: 150_000,
          schedule: createDefaultHallSchedule(),
        },
      ],
    });
    expect(result.success).toBe(true);
  });

  it('accepts a client booking with business and hall names', () => {
    const result = clientBookingSchema.safeParse({
      id: validUuid,
      businessId: validUuid,
      hallId: validUuid,
      clientUserId: validUuid,
      clientName: 'Анна',
      clientPhone: '+79001234567',
      createdByUserId: null,
      startsAt,
      endsAt,
      status: 'confirmed',
      source: 'public',
      baseAmount: 150_000,
      discountAmount: 0,
      totalAmount: 150_000,
      promoCodeId: null,
      version: 1,
      cancelledAt: null,
      createdAt: startsAt,
      updatedAt: startsAt,
      businessName: 'Demo Studio',
      businessSlug: 'demo-studio',
      hallName: 'Большой зал',
      timezone: 'Europe/Moscow',
    });
    expect(result.success).toBe(true);
  });

  it('validates the client bookings filter query', () => {
    expect(myBookingsQuerySchema.safeParse({}).success).toBe(true);
    expect(myBookingsQuerySchema.safeParse({ filter: 'upcoming' }).success).toBe(true);
    expect(myBookingsQuerySchema.safeParse({ filter: 'past' }).success).toBe(true);
    expect(myBookingsQuerySchema.safeParse({ filter: 'cancelled' }).success).toBe(true);
    expect(myBookingsQuerySchema.safeParse({ filter: 'all' }).success).toBe(false);
  });
});

describe('integration contract', () => {
  it('parses optional status and eventType filters of the delivery log', () => {
    expect(webhookDeliveriesQuerySchema.parse({})).toEqual({});
    expect(
      webhookDeliveriesQuerySchema.parse({ status: 'failed', eventType: 'booking.cancelled' }),
    ).toEqual({ status: 'failed', eventType: 'booking.cancelled' });
    expect(webhookDeliveriesQuerySchema.safeParse({ status: 'dead' }).success).toBe(false);
    expect(webhookDeliveriesQuerySchema.safeParse({ eventType: 'booking.deleted' }).success).toBe(
      false,
    );
  });

  it('validates the Idempotency-Key header value', () => {
    expect(idempotencyKeySchema.parse('  key-1 ')).toBe('key-1');
    expect(idempotencyKeySchema.safeParse('').success).toBe(false);
    expect(idempotencyKeySchema.safeParse('   ').success).toBe(false);
    expect(idempotencyKeySchema.safeParse('x'.repeat(129)).success).toBe(false);
  });
});
