import { describe, expect, it } from 'vitest';
import { DomainError } from '../../../common/errors/domain-error';
import { calculateQuote, roundHalfUpDivide, validateQuoteInterval } from './quote';
import {
  assertValidPricingRule,
  findConflictingPricingRule,
  getPricingRuleValidationIssues,
  type NewPricingRuleShape,
  type PricingRuleShape,
} from './rules';

const moscowTimeZone = 'Europe/Moscow';

const fallbackRule: PricingRuleShape = {
  id: 'fallback',
  dayOfWeek: null,
  startsAtMinute: 0,
  endsAtMinute: 1440,
  durationFromMinutes: 0,
  pricePerHour: 150_000,
};

function createRule(
  pricingRuleInput: Partial<PricingRuleShape> &
    Pick<PricingRuleShape, 'id' | 'dayOfWeek' | 'startsAtMinute' | 'endsAtMinute' | 'pricePerHour'>,
): PricingRuleShape {
  return { durationFromMinutes: 0, ...pricingRuleInput };
}

function createQuote(
  pricingRules: readonly PricingRuleShape[],
  startsAtIso: string,
  endsAtIso: string,
) {
  return calculateQuote({
    pricingRules,
    startsAt: new Date(startsAtIso),
    endsAt: new Date(endsAtIso),
    businessTimeZone: moscowTimeZone,
  });
}

function readErrorCode(runCalculation: () => unknown): string | undefined {
  try {
    runCalculation();
  } catch (error) {
    if (error instanceof DomainError) {
      return error.code;
    }
    throw error;
  }
  return undefined;
}

describe('rounding helpers and interval validation', () => {
  it('rounds halves up with integer arithmetic', () => {
    expect(roundHalfUpDivide(0, 60)).toBe(0);
    expect(roundHalfUpDivide(29, 60)).toBe(0);
    expect(roundHalfUpDivide(30, 60)).toBe(1);
    expect(roundHalfUpDivide(90, 60)).toBe(2);
    expect(roundHalfUpDivide(150, 60)).toBe(3);
    expect(roundHalfUpDivide(60, 60)).toBe(1);
  });

  it('validates interval bounds, minute alignment and duration limits', () => {
    const validInterval = validateQuoteInterval(
      new Date('2026-12-28T07:00:00.000Z'),
      new Date('2026-12-28T08:00:00.000Z'),
    );
    expect(validInterval.totalMinutes).toBe(60);

    expect(
      readErrorCode(() =>
        validateQuoteInterval(
          new Date('2026-12-28T08:00:00.000Z'),
          new Date('2026-12-28T08:00:00.000Z'),
        ),
      ),
    ).toBe('INVALID_TIME_RANGE');
    expect(
      readErrorCode(() =>
        validateQuoteInterval(
          new Date('2026-12-28T08:00:00.000Z'),
          new Date('2026-12-28T07:00:00.000Z'),
        ),
      ),
    ).toBe('INVALID_TIME_RANGE');
    expect(
      readErrorCode(() =>
        validateQuoteInterval(
          new Date('2026-12-28T07:00:30.000Z'),
          new Date('2026-12-28T08:00:30.000Z'),
        ),
      ),
    ).toBe('INVALID_TIME_RANGE');
    expect(
      readErrorCode(() =>
        validateQuoteInterval(
          new Date('2026-12-28T07:00:00.000Z'),
          new Date('2026-12-28T07:29:00.000Z'),
        ),
      ),
    ).toBe('BOOKING_DURATION_OUT_OF_RANGE');
    expect(
      readErrorCode(() =>
        validateQuoteInterval(
          new Date('2026-12-28T07:00:00.000Z'),
          new Date('2026-12-29T07:01:00.000Z'),
        ),
      ),
    ).toBe('BOOKING_DURATION_OUT_OF_RANGE');
  });
});

describe('pricing engine', () => {
  it('uses the fallback rule and rounds an incomplete hour half-up', () => {
    const halfUpQuote = createQuote(
      [{ ...fallbackRule, pricePerHour: 100_001 }],
      '2026-12-28T07:00:00.000Z',
      '2026-12-28T08:30:00.000Z',
    );

    // 90 minutes at 100_001 kopecks/hour = 150_001.5 kopecks → half-up 150_002.
    expect(halfUpQuote.baseAmount).toBe(150_002);
    expect(halfUpQuote.totalMinutes).toBe(90);
    expect(halfUpQuote.segments).toEqual([
      {
        from: '2026-12-28T07:00:00.000Z',
        to: '2026-12-28T08:30:00.000Z',
        dayOfWeek: 1,
        pricingRuleId: 'fallback',
        pricePerHour: 100_001,
        minutes: 90,
        amount: 150_002,
      },
    ]);

    // 40 minutes at 100_001 kopecks/hour = 66_667.33 kopecks → rounds down to 66_667.
    const roundedDownQuote = createQuote(
      [{ ...fallbackRule, pricePerHour: 100_001 }],
      '2026-12-28T07:00:00.000Z',
      '2026-12-28T07:40:00.000Z',
    );
    expect(roundedDownQuote.baseAmount).toBe(66_667);
    expect(roundedDownQuote.segments[0]?.amount).toBe(66_667);
  });

  it('splits one booking into several pricing windows of the same day', () => {
    const rules = [
      fallbackRule,
      createRule({
        id: 'monday-morning',
        dayOfWeek: 1,
        startsAtMinute: 600,
        endsAtMinute: 840,
        pricePerHour: 200_000,
      }),
      createRule({
        id: 'monday-evening',
        dayOfWeek: 1,
        startsAtMinute: 1080,
        endsAtMinute: 1320,
        pricePerHour: 120_000,
      }),
    ];

    // Monday 13:00–19:00 Moscow time = 10:00–16:00 UTC.
    const quote = createQuote(rules, '2026-12-28T10:00:00.000Z', '2026-12-28T16:00:00.000Z');

    expect(quote.totalMinutes).toBe(360);
    expect(quote.segments.map((segment) => segment.pricingRuleId)).toEqual([
      'monday-morning',
      'fallback',
      'monday-evening',
    ]);
    expect(quote.segments.map((segment) => segment.minutes)).toEqual([60, 240, 60]);
    expect(quote.segments.map((segment) => segment.amount)).toEqual([200_000, 600_000, 120_000]);
    expect(quote.segments.map((segment) => segment.dayOfWeek)).toEqual([1, 1, 1]);
    expect(quote.baseAmount).toBe(920_000);
  });

  it('crosses midnight and switches the weekday rule', () => {
    const rules = [
      { ...fallbackRule, pricePerHour: 100_000 },
      createRule({
        id: 'sunday',
        dayOfWeek: 7,
        startsAtMinute: 0,
        endsAtMinute: 1440,
        pricePerHour: 180_000,
      }),
      createRule({
        id: 'monday',
        dayOfWeek: 1,
        startsAtMinute: 0,
        endsAtMinute: 1440,
        pricePerHour: 240_000,
      }),
    ];

    // Sunday 23:00 – Monday 01:00 Moscow time = 2026-12-27T20:00Z – 2026-12-27T22:00Z.
    const quote = createQuote(rules, '2026-12-27T20:00:00.000Z', '2026-12-27T22:00:00.000Z');

    expect(quote.totalMinutes).toBe(120);
    expect(quote.segments).toEqual([
      {
        from: '2026-12-27T20:00:00.000Z',
        to: '2026-12-27T21:00:00.000Z',
        dayOfWeek: 7,
        pricingRuleId: 'sunday',
        pricePerHour: 180_000,
        minutes: 60,
        amount: 180_000,
      },
      {
        from: '2026-12-27T21:00:00.000Z',
        to: '2026-12-27T22:00:00.000Z',
        dayOfWeek: 1,
        pricingRuleId: 'monday',
        pricePerHour: 240_000,
        minutes: 60,
        amount: 240_000,
      },
    ]);
    expect(quote.baseAmount).toBe(420_000);
  });

  it('splits an interval at the local midnight boundary even when one fallback rule is used', () => {
    const quote = createQuote(
      [fallbackRule],
      '2026-12-27T20:00:00.000Z',
      '2026-12-27T22:00:00.000Z',
    );

    expect(quote.segments.map((segment) => segment.dayOfWeek)).toEqual([7, 1]);
    expect(quote.segments.map((segment) => segment.pricingRuleId)).toEqual([
      'fallback',
      'fallback',
    ]);
    expect(quote.baseAmount).toBe(300_000);
  });

  it('applies different rules for weekdays and weekends', () => {
    const rules = [
      { ...fallbackRule, pricePerHour: 100_000 },
      createRule({
        id: 'saturday',
        dayOfWeek: 6,
        startsAtMinute: 0,
        endsAtMinute: 1440,
        pricePerHour: 160_000,
      }),
      createRule({
        id: 'sunday',
        dayOfWeek: 7,
        startsAtMinute: 0,
        endsAtMinute: 1440,
        pricePerHour: 120_000,
      }),
    ];

    // Saturday 10:00–12:00, Sunday 10:00–12:00 and Monday 10:00–12:00 Moscow time.
    expect(
      createQuote(rules, '2026-12-26T07:00:00.000Z', '2026-12-26T09:00:00.000Z').baseAmount,
    ).toBe(320_000);
    expect(
      createQuote(rules, '2026-12-27T07:00:00.000Z', '2026-12-27T09:00:00.000Z').baseAmount,
    ).toBe(240_000);
    expect(
      createQuote(rules, '2026-12-28T07:00:00.000Z', '2026-12-28T09:00:00.000Z').baseAmount,
    ).toBe(200_000);
  });

  it('selects duration thresholds and prefers a specific weekday over an any-day rule', () => {
    const durationRules = [
      fallbackRule,
      createRule({
        id: 'long-180',
        dayOfWeek: null,
        startsAtMinute: 0,
        endsAtMinute: 1440,
        durationFromMinutes: 180,
        pricePerHour: 120_000,
      }),
      createRule({
        id: 'long-360',
        dayOfWeek: null,
        startsAtMinute: 0,
        endsAtMinute: 1440,
        durationFromMinutes: 360,
        pricePerHour: 90_000,
      }),
    ];

    // Monday 10:00 Moscow time = 07:00 UTC.
    expect(
      createQuote(durationRules, '2026-12-28T07:00:00.000Z', '2026-12-28T08:30:00.000Z').baseAmount,
    ).toBe(225_000);
    const threeHoursQuote = createQuote(
      durationRules,
      '2026-12-28T07:00:00.000Z',
      '2026-12-28T10:00:00.000Z',
    );
    expect(threeHoursQuote.segments.map((segment) => segment.pricingRuleId)).toEqual(['long-180']);
    expect(threeHoursQuote.baseAmount).toBe(360_000);
    expect(
      createQuote(durationRules, '2026-12-28T07:00:00.000Z', '2026-12-28T13:00:00.000Z').baseAmount,
    ).toBe(540_000);

    const mondayBaseRule = createRule({
      id: 'monday-base',
      dayOfWeek: 1,
      startsAtMinute: 0,
      endsAtMinute: 1440,
      pricePerHour: 250_000,
    });
    const anyDayLongRule = createRule({
      id: 'any-day-long',
      dayOfWeek: null,
      startsAtMinute: 0,
      endsAtMinute: 1440,
      durationFromMinutes: 180,
      pricePerHour: 120_000,
    });
    const mondayLongRule = createRule({
      id: 'monday-long',
      dayOfWeek: 1,
      startsAtMinute: 0,
      endsAtMinute: 1440,
      durationFromMinutes: 180,
      pricePerHour: 200_000,
    });
    const dayAndDurationRules = [fallbackRule, mondayBaseRule, anyDayLongRule, mondayLongRule];

    // A specific weekday beats an any-day rule even when the any-day rule has a higher threshold.
    const mondayThreeHours = createQuote(
      [fallbackRule, mondayBaseRule, anyDayLongRule],
      '2026-12-28T07:00:00.000Z',
      '2026-12-28T10:00:00.000Z',
    );
    expect(mondayThreeHours.segments[0]?.pricingRuleId).toBe('monday-base');
    expect(mondayThreeHours.baseAmount).toBe(750_000);

    // Within the same weekday the larger duration threshold wins.
    const mondayLongQuote = createQuote(
      dayAndDurationRules,
      '2026-12-28T07:00:00.000Z',
      '2026-12-28T10:00:00.000Z',
    );
    expect(mondayLongQuote.segments[0]?.pricingRuleId).toBe('monday-long');
    expect(mondayLongQuote.baseAmount).toBe(600_000);
  });

  it('handles minute boundaries and touching rule windows without gaps', () => {
    const rules = [
      fallbackRule,
      createRule({
        id: 'morning',
        dayOfWeek: 1,
        startsAtMinute: 600,
        endsAtMinute: 720,
        pricePerHour: 200_000,
      }),
      createRule({
        id: 'midday',
        dayOfWeek: 1,
        startsAtMinute: 720,
        endsAtMinute: 840,
        pricePerHour: 100_000,
      }),
    ];

    // Monday 11:00–13:00 Moscow time: the touching boundary at 12:00 splits the booking without a gap.
    const touchingQuote = createQuote(
      rules,
      '2026-12-28T08:00:00.000Z',
      '2026-12-28T10:00:00.000Z',
    );
    expect(touchingQuote.segments.map((segment) => segment.pricingRuleId)).toEqual([
      'morning',
      'midday',
    ]);
    expect(touchingQuote.segments.map((segment) => segment.minutes)).toEqual([60, 60]);
    expect(touchingQuote.baseAmount).toBe(300_000);

    // Monday 10:00–13:00 starts exactly at the window opening and ends inside the next rule.
    const boundaryStartQuote = createQuote(
      rules,
      '2026-12-28T07:00:00.000Z',
      '2026-12-28T10:00:00.000Z',
    );
    expect(boundaryStartQuote.segments.map((segment) => segment.pricingRuleId)).toEqual([
      'morning',
      'midday',
    ]);
    expect(boundaryStartQuote.segments.map((segment) => segment.minutes)).toEqual([120, 60]);
    expect(boundaryStartQuote.baseAmount).toBe(500_000);

    // Monday 12:00–15:00: midday window ends at 14:00 and fallback covers 14:00–15:00.
    const windowEndQuote = createQuote(
      rules,
      '2026-12-28T09:00:00.000Z',
      '2026-12-28T12:00:00.000Z',
    );
    expect(windowEndQuote.segments.map((segment) => segment.pricingRuleId)).toEqual([
      'midday',
      'fallback',
    ]);
    expect(windowEndQuote.baseAmount).toBe(350_000);
  });

  it('supports a rule window ending at 24:00 and continues with the next day', () => {
    const rules = [
      fallbackRule,
      createRule({
        id: 'monday-late',
        dayOfWeek: 1,
        startsAtMinute: 1320,
        endsAtMinute: 1440,
        pricePerHour: 200_000,
      }),
    ];

    // Monday 23:00 – Tuesday 00:30 Moscow time = 20:00–21:30 UTC.
    const quote = createQuote(rules, '2026-12-28T20:00:00.000Z', '2026-12-28T21:30:00.000Z');

    expect(quote.segments.map((segment) => segment.pricingRuleId)).toEqual([
      'monday-late',
      'fallback',
    ]);
    expect(quote.segments.map((segment) => segment.dayOfWeek)).toEqual([1, 2]);
    expect(quote.segments.map((segment) => segment.minutes)).toEqual([60, 30]);
    expect(quote.segments.map((segment) => segment.amount)).toEqual([200_000, 75_000]);
    expect(quote.baseAmount).toBe(275_000);
  });

  it('keeps the exact total and moves the rounding residual to the last segments', () => {
    const rules = [
      { ...fallbackRule, pricePerHour: 100_001 },
      createRule({
        id: 'slot-1',
        dayOfWeek: 1,
        startsAtMinute: 600,
        endsAtMinute: 610,
        pricePerHour: 100_001,
      }),
      createRule({
        id: 'slot-2',
        dayOfWeek: 1,
        startsAtMinute: 610,
        endsAtMinute: 620,
        pricePerHour: 100_001,
      }),
      createRule({
        id: 'slot-3',
        dayOfWeek: 1,
        startsAtMinute: 620,
        endsAtMinute: 630,
        pricePerHour: 100_001,
      }),
      createRule({
        id: 'slot-4',
        dayOfWeek: 1,
        startsAtMinute: 630,
        endsAtMinute: 640,
        pricePerHour: 100_001,
      }),
    ];

    // Monday 10:00–10:40 Moscow time = 07:00–07:40 UTC: 4 segments × 10 min.
    const quote = createQuote(rules, '2026-12-28T07:00:00.000Z', '2026-12-28T07:40:00.000Z');

    expect(quote.segments.map((segment) => segment.minutes)).toEqual([10, 10, 10, 10]);
    expect(quote.segments.map((segment) => segment.amount)).toEqual([
      16_667, 16_667, 16_667, 16_666,
    ]);
    expect(quote.baseAmount).toBe(66_667);
    expect(quote.segments.reduce((sum, segment) => sum + segment.amount, 0)).toBe(quote.baseAmount);
  });

  it('never makes a segment amount negative while distributing a negative residual', () => {
    const rules = [
      { ...fallbackRule, pricePerHour: 100_000 },
      createRule({
        id: 'first-half',
        dayOfWeek: 1,
        startsAtMinute: 610,
        endsAtMinute: 640,
        pricePerHour: 1,
      }),
      createRule({
        id: 'second-half',
        dayOfWeek: 1,
        startsAtMinute: 640,
        endsAtMinute: 670,
        pricePerHour: 1,
      }),
      createRule({
        id: 'free-minute',
        dayOfWeek: 1,
        startsAtMinute: 670,
        endsAtMinute: 671,
        pricePerHour: 0,
      }),
    ];

    // Monday 10:10–11:11 Moscow time = 07:10–08:11 UTC: 30 + 30 min at 1 kopeck/hour and 1 free minute.
    const quote = createQuote(rules, '2026-12-28T07:10:00.000Z', '2026-12-28T08:11:00.000Z');

    expect(quote.segments.map((segment) => segment.pricingRuleId)).toEqual([
      'first-half',
      'second-half',
      'free-minute',
    ]);
    expect(quote.segments.map((segment) => segment.amount)).toEqual([1, 0, 0]);
    expect(quote.baseAmount).toBe(1);
    expect(quote.segments.every((segment) => segment.amount >= 0)).toBe(true);
  });

  it('accepts the exact 30 minute and 24 hour boundaries', () => {
    const thirtyMinutesQuote = createQuote(
      [fallbackRule],
      '2026-12-28T07:00:00.000Z',
      '2026-12-28T07:30:00.000Z',
    );
    expect(thirtyMinutesQuote.totalMinutes).toBe(30);
    expect(thirtyMinutesQuote.baseAmount).toBe(75_000);

    // Monday 00:00 – Tuesday 00:00 Moscow time = 2026-12-27T21:00Z – 2026-12-28T21:00Z.
    const fullDayQuote = createQuote(
      [fallbackRule],
      '2026-12-27T21:00:00.000Z',
      '2026-12-28T21:00:00.000Z',
    );
    expect(fullDayQuote.totalMinutes).toBe(1440);
    // 00:00–24:00 is a single local weekday (Monday) covered by one segment.
    expect(fullDayQuote.segments.map((segment) => segment.minutes)).toEqual([1440]);
    expect(fullDayQuote.segments.map((segment) => segment.dayOfWeek)).toEqual([1]);
    expect(fullDayQuote.baseAmount).toBe(3_600_000);
  });

  it('throws PRICING_RULE_MISSING when a segment has no covering rule', () => {
    expect(
      readErrorCode(() => createQuote([], '2026-12-28T07:00:00.000Z', '2026-12-28T08:00:00.000Z')),
    ).toBe('PRICING_RULE_MISSING');

    const narrowedFallback = createRule({
      id: 'fallback',
      dayOfWeek: null,
      startsAtMinute: 600,
      endsAtMinute: 1320,
      pricePerHour: 150_000,
    });
    let thrownError: unknown;
    try {
      // Monday 21:30–22:30 Moscow time = 18:30–19:30 UTC; 22:00–22:30 is uncovered.
      createQuote([narrowedFallback], '2026-12-28T18:30:00.000Z', '2026-12-28T19:30:00.000Z');
    } catch (error) {
      thrownError = error;
    }
    expect(thrownError).toMatchObject({
      code: 'PRICING_RULE_MISSING',
      details: {
        from: '2026-12-28T19:00:00.000Z',
        to: '2026-12-28T19:30:00.000Z',
        startsAtMinute: 1320,
        endsAtMinute: 1350,
      },
    });
  });

  it('rejects an inverted interval as INVALID_TIME_RANGE', () => {
    expect(
      readErrorCode(() =>
        createQuote([fallbackRule], '2026-12-28T08:00:00.000Z', '2026-12-28T08:00:00.000Z'),
      ),
    ).toBe('INVALID_TIME_RANGE');
  });
});

describe('pricing rule validation and conflicts', () => {
  const validRuleInput: NewPricingRuleShape = {
    dayOfWeek: 1,
    startsAtMinute: 600,
    endsAtMinute: 1320,
    durationFromMinutes: 0,
    pricePerHour: 150_000,
  };

  it('validates rule fields independently of the contract schema', () => {
    expect(getPricingRuleValidationIssues(validRuleInput)).toEqual([]);
    expect(getPricingRuleValidationIssues({ ...validRuleInput, pricePerHour: 0 })).toEqual([]);
    expect(getPricingRuleValidationIssues({ ...validRuleInput, pricePerHour: -1 })).toEqual([
      expect.objectContaining({ path: 'pricePerHour' }),
    ]);
    expect(
      getPricingRuleValidationIssues({ ...validRuleInput, durationFromMinutes: 1441 }),
    ).toEqual([expect.objectContaining({ path: 'durationFromMinutes' })]);
    expect(getPricingRuleValidationIssues({ ...validRuleInput, dayOfWeek: 8 })).toEqual([
      expect.objectContaining({ path: 'dayOfWeek' }),
    ]);
    expect(
      getPricingRuleValidationIssues({
        ...validRuleInput,
        startsAtMinute: 1320,
        endsAtMinute: 600,
      }),
    ).toEqual([expect.objectContaining({ path: 'endsAtMinute' })]);
    expect(getPricingRuleValidationIssues({ ...validRuleInput, endsAtMinute: 1441 })).toEqual([
      expect.objectContaining({ path: 'startsAtMinute' }),
    ]);
    expect(() =>
      assertValidPricingRule({ ...validRuleInput, startsAtMinute: 600, endsAtMinute: 600 }),
    ).toThrowError(expect.objectContaining({ code: 'PRICING_RULE_INVALID', httpStatus: 422 }));
  });

  it('finds overlaps only for rules with the same day and duration threshold', () => {
    const anyDayEvening = createRule({
      id: 'evening',
      dayOfWeek: null,
      startsAtMinute: 1080,
      endsAtMinute: 1320,
      pricePerHour: 180_000,
    });
    expect(
      findConflictingPricingRule([fallbackRule], {
        dayOfWeek: null,
        startsAtMinute: 1080,
        endsAtMinute: 1320,
        durationFromMinutes: 0,
        pricePerHour: 180_000,
      }),
    ).toEqual(fallbackRule);

    expect(
      findConflictingPricingRule([fallbackRule], {
        dayOfWeek: null,
        startsAtMinute: 1080,
        endsAtMinute: 1320,
        durationFromMinutes: 120,
        pricePerHour: 180_000,
      }),
    ).toBeUndefined();

    const mondayMorning = createRule({
      id: 'monday-morning',
      dayOfWeek: 1,
      startsAtMinute: 600,
      endsAtMinute: 720,
      pricePerHour: 200_000,
    });
    expect(
      findConflictingPricingRule([fallbackRule, mondayMorning], {
        dayOfWeek: 1,
        startsAtMinute: 660,
        endsAtMinute: 780,
        durationFromMinutes: 0,
        pricePerHour: 150_000,
      }),
    ).toEqual(mondayMorning);
    expect(
      findConflictingPricingRule([fallbackRule, mondayMorning], {
        dayOfWeek: 1,
        startsAtMinute: 720,
        endsAtMinute: 840,
        durationFromMinutes: 0,
        pricePerHour: 150_000,
      }),
    ).toBeUndefined();
    expect(
      findConflictingPricingRule([fallbackRule, mondayMorning], {
        dayOfWeek: 1,
        startsAtMinute: 660,
        endsAtMinute: 780,
        durationFromMinutes: 120,
        pricePerHour: 150_000,
      }),
    ).toBeUndefined();
    expect(
      findConflictingPricingRule([fallbackRule, anyDayEvening], {
        dayOfWeek: 1,
        startsAtMinute: 1080,
        endsAtMinute: 1320,
        durationFromMinutes: 0,
        pricePerHour: 150_000,
      }),
    ).toBeUndefined();
  });

  it('excludes the rule being edited from conflict detection', () => {
    const mondayMorning = createRule({
      id: 'monday-morning',
      dayOfWeek: 1,
      startsAtMinute: 600,
      endsAtMinute: 720,
      pricePerHour: 200_000,
    });
    const overlappingCandidate = {
      dayOfWeek: 1,
      startsAtMinute: 600,
      endsAtMinute: 780,
      durationFromMinutes: 0,
      pricePerHour: 210_000,
    };

    expect(findConflictingPricingRule([fallbackRule, mondayMorning], overlappingCandidate)).toEqual(
      mondayMorning,
    );
    expect(
      findConflictingPricingRule(
        [fallbackRule, mondayMorning],
        overlappingCandidate,
        'monday-morning',
      ),
    ).toBeUndefined();
  });
});
