import {
  createDefaultHallSchedule,
  type HallSchedule,
  type HallScheduleDay,
  hallScheduleSchema,
} from '@booking/contracts';
import { describe, expect, it } from 'vitest';
import { DomainError } from '../../../common/errors/domain-error';
import {
  assertValidHallSchedule,
  getScheduleValidationIssues,
  getWorkingIntervalsForDate,
  isIntervalWithinWorkingHours,
} from './schedule';

const moscowTimeZone = 'Europe/Moscow';
// 2026-12-28 is Monday, 2026-12-27 is Sunday.
const mondayDate = '2026-12-28';
const sundayDate = '2026-12-27';
const mondayOpensAtUtc = new Date('2026-12-28T07:00:00.000Z');
const mondayClosesAtUtc = new Date('2026-12-28T19:00:00.000Z');

function replaceScheduleDay(
  scheduleDays: readonly HallScheduleDay[],
  dayOfWeek: number,
  scheduleDayPatch: Partial<HallScheduleDay>,
): HallScheduleDay[] {
  return scheduleDays.map((scheduleDay) =>
    scheduleDay.dayOfWeek === dayOfWeek ? { ...scheduleDay, ...scheduleDayPatch } : scheduleDay,
  );
}

function createSchedule(scheduleDays: HallScheduleDay[]): HallSchedule {
  return { days: scheduleDays };
}

describe('hall schedule validation', () => {
  it('accepts the default schedule', () => {
    expect(getScheduleValidationIssues(createDefaultHallSchedule())).toEqual([]);
    expect(() => assertValidHallSchedule(createDefaultHallSchedule())).not.toThrow();
  });

  it('rejects a working day with closesAtMinute <= opensAtMinute', () => {
    const invalidSchedule = createSchedule(
      replaceScheduleDay(createDefaultHallSchedule().days, 1, {
        opensAtMinute: 1320,
        closesAtMinute: 600,
      }),
    );

    const validationIssues = getScheduleValidationIssues(invalidSchedule);
    expect(validationIssues).toEqual([
      {
        path: 'days.0.closesAtMinute',
        message: 'closesAtMinute must be greater than opensAtMinute for a working day',
      },
    ]);
    expect(() => assertValidHallSchedule(invalidSchedule)).toThrow(DomainError);
    try {
      assertValidHallSchedule(invalidSchedule);
    } catch (error) {
      expect((error as DomainError).code).toBe('SCHEDULE_INVALID');
      expect((error as DomainError).httpStatus).toBe(422);
    }
  });

  it('rejects a working day with equal opening and closing minutes', () => {
    const zeroLengthDay = createSchedule(
      replaceScheduleDay(createDefaultHallSchedule().days, 3, {
        opensAtMinute: 600,
        closesAtMinute: 600,
      }),
    );

    expect(getScheduleValidationIssues(zeroLengthDay)).toHaveLength(1);
  });

  it('ignores the times of a non-working day', () => {
    const dayOffSchedule = createSchedule(
      replaceScheduleDay(createDefaultHallSchedule().days, 7, {
        isWorking: false,
        opensAtMinute: 1320,
        closesAtMinute: 0,
      }),
    );

    expect(getScheduleValidationIssues(dayOffSchedule)).toEqual([]);
  });

  it('rejects duplicate weekdays, missing days and out-of-range minutes', () => {
    const duplicatedSchedule = createSchedule(
      createDefaultHallSchedule().days.map((scheduleDay, dayIndex) =>
        dayIndex === 1 ? { ...scheduleDay, dayOfWeek: 1 } : scheduleDay,
      ),
    );
    expect(getScheduleValidationIssues(duplicatedSchedule)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ path: 'days.1.dayOfWeek' }),
        expect.objectContaining({ path: 'days' }),
      ]),
    );

    const shortSchedule = createSchedule(createDefaultHallSchedule().days.slice(0, 6));
    expect(getScheduleValidationIssues(shortSchedule)).toEqual(
      expect.arrayContaining([expect.objectContaining({ path: 'days' })]),
    );

    const outOfRangeSchedule = createSchedule(
      replaceScheduleDay(createDefaultHallSchedule().days, 2, {
        closesAtMinute: 1441,
      }),
    );
    expect(getScheduleValidationIssues(outOfRangeSchedule)).toEqual([
      expect.objectContaining({ path: 'days.1' }),
    ]);
  });

  it('keeps the contract schema and domain validation in agreement', () => {
    expect(hallScheduleSchema.safeParse(createDefaultHallSchedule()).success).toBe(true);
    const dayOffSchedule = createSchedule(
      replaceScheduleDay(createDefaultHallSchedule().days, 7, {
        isWorking: false,
        opensAtMinute: 1320,
        closesAtMinute: 0,
      }),
    );
    expect(hallScheduleSchema.safeParse(dayOffSchedule).success).toBe(true);
  });
});

describe('working intervals of a local date', () => {
  it('returns one half-open interval in UTC for a working day in the business timezone', () => {
    const workingIntervals = getWorkingIntervalsForDate(
      createDefaultHallSchedule().days,
      mondayDate,
      moscowTimeZone,
    );

    expect(workingIntervals).toEqual([
      { localDate: mondayDate, startsAt: mondayOpensAtUtc, endsAt: mondayClosesAtUtc },
    ]);
  });

  it('returns no intervals for a closed day', () => {
    const daysWithSundayOff = replaceScheduleDay(createDefaultHallSchedule().days, 7, {
      isWorking: false,
    });

    expect(getWorkingIntervalsForDate(daysWithSundayOff, sundayDate, moscowTimeZone)).toEqual([]);
  });

  it('uses the weekday of the local date, not the UTC date', () => {
    const daysWithSundayOff = replaceScheduleDay(createDefaultHallSchedule().days, 7, {
      isWorking: false,
    });

    // Monday 00:00–01:00 in Moscow is still Sunday in UTC, but must follow the Monday schedule.
    const mondayNightDays = createDefaultHallSchedule().days.map((scheduleDay) =>
      scheduleDay.dayOfWeek === 1
        ? { dayOfWeek: 1, isWorking: true, opensAtMinute: 0, closesAtMinute: 60 }
        : { ...scheduleDay, isWorking: false },
    );
    const mondayNightInterval = getWorkingIntervalsForDate(
      mondayNightDays,
      mondayDate,
      moscowTimeZone,
    );

    expect(mondayNightInterval).toEqual([
      {
        localDate: mondayDate,
        startsAt: new Date('2026-12-27T21:00:00.000Z'),
        endsAt: new Date('2026-12-27T22:00:00.000Z'),
      },
    ]);
    expect(getWorkingIntervalsForDate(daysWithSundayOff, sundayDate, moscowTimeZone)).toEqual([]);
  });

  it('shifts UTC instants for another business timezone', () => {
    const yekaterinburgIntervals = getWorkingIntervalsForDate(
      createDefaultHallSchedule().days,
      mondayDate,
      'Asia/Yekaterinburg',
    );

    expect(yekaterinburgIntervals).toEqual([
      {
        localDate: mondayDate,
        startsAt: new Date('2026-12-28T05:00:00.000Z'),
        endsAt: new Date('2026-12-28T17:00:00.000Z'),
      },
    ]);
  });

  it('treats closing minute 1440 as the midnight of the next day', () => {
    const aroundTheClockDays = replaceScheduleDay(createDefaultHallSchedule().days, 1, {
      opensAtMinute: 0,
      closesAtMinute: 1440,
    });

    expect(getWorkingIntervalsForDate(aroundTheClockDays, mondayDate, moscowTimeZone)).toEqual([
      {
        localDate: mondayDate,
        startsAt: new Date('2026-12-27T21:00:00.000Z'),
        endsAt: new Date('2026-12-28T21:00:00.000Z'),
      },
    ]);
  });

  it('rejects a malformed local date', () => {
    expect(() =>
      getWorkingIntervalsForDate(createDefaultHallSchedule().days, '28.12.2026', moscowTimeZone),
    ).toThrow(DomainError);
    expect(() =>
      getWorkingIntervalsForDate(createDefaultHallSchedule().days, '2026-02-31', moscowTimeZone),
    ).toThrow(DomainError);
  });
});

describe('interval within working hours', () => {
  const defaultDays = createDefaultHallSchedule().days;

  it('accepts an interval inside the working day', () => {
    expect(
      isIntervalWithinWorkingHours(
        defaultDays,
        new Date('2026-12-28T09:00:00.000Z'),
        new Date('2026-12-28T12:30:00.000Z'),
        moscowTimeZone,
      ),
    ).toBe(true);
  });

  it('accepts boundaries: starting at opensAt and ending at closesAt', () => {
    expect(
      isIntervalWithinWorkingHours(
        defaultDays,
        mondayOpensAtUtc,
        mondayClosesAtUtc,
        moscowTimeZone,
      ),
    ).toBe(true);
  });

  it('rejects a start before opening and an end after closing', () => {
    expect(
      isIntervalWithinWorkingHours(
        defaultDays,
        new Date('2026-12-28T06:59:00.000Z'),
        new Date('2026-12-28T10:00:00.000Z'),
        moscowTimeZone,
      ),
    ).toBe(false);
    expect(
      isIntervalWithinWorkingHours(
        defaultDays,
        new Date('2026-12-28T18:00:00.000Z'),
        new Date('2026-12-28T19:01:00.000Z'),
        moscowTimeZone,
      ),
    ).toBe(false);
  });

  it('rejects any interval on a closed day', () => {
    const daysWithSundayOff = replaceScheduleDay(defaultDays, 7, { isWorking: false });
    expect(
      isIntervalWithinWorkingHours(
        daysWithSundayOff,
        new Date('2026-12-27T09:00:00.000Z'),
        new Date('2026-12-27T12:00:00.000Z'),
        moscowTimeZone,
      ),
    ).toBe(false);
  });

  it('uses the hours of the specific weekday', () => {
    const daysWithShortSaturday = replaceScheduleDay(defaultDays, 6, {
      opensAtMinute: 720,
      closesAtMinute: 1080,
    });
    // 2026-12-26 is Saturday: 12:00–18:00 Moscow time = 09:00–15:00 UTC.
    expect(
      isIntervalWithinWorkingHours(
        daysWithShortSaturday,
        new Date('2026-12-26T09:00:00.000Z'),
        new Date('2026-12-26T15:00:00.000Z'),
        moscowTimeZone,
      ),
    ).toBe(true);
    expect(
      isIntervalWithinWorkingHours(
        daysWithShortSaturday,
        new Date('2026-12-26T08:00:00.000Z'),
        new Date('2026-12-26T10:00:00.000Z'),
        moscowTimeZone,
      ),
    ).toBe(false);
  });

  it('rejects an empty or inverted interval', () => {
    expect(
      isIntervalWithinWorkingHours(defaultDays, mondayOpensAtUtc, mondayOpensAtUtc, moscowTimeZone),
    ).toBe(false);
    expect(
      isIntervalWithinWorkingHours(
        defaultDays,
        mondayClosesAtUtc,
        mondayOpensAtUtc,
        moscowTimeZone,
      ),
    ).toBe(false);
  });

  it('allows spanning midnight only when consecutive days cover the boundary', () => {
    const mondayAroundTheClock = replaceScheduleDay(defaultDays, 1, {
      opensAtMinute: 0,
      closesAtMinute: 1440,
    });
    const tuesdayAroundTheClock = replaceScheduleDay(mondayAroundTheClock, 2, {
      opensAtMinute: 0,
      closesAtMinute: 1440,
    });

    // Monday 23:00 – Tuesday 01:00 Moscow time = 2026-12-28T20:00Z – 2026-12-28T22:00Z.
    expect(
      isIntervalWithinWorkingHours(
        tuesdayAroundTheClock,
        new Date('2026-12-28T20:00:00.000Z'),
        new Date('2026-12-28T22:00:00.000Z'),
        moscowTimeZone,
      ),
    ).toBe(true);

    // If Tuesday opens at 10:00, the part after midnight is outside working hours.
    const tuesdayDefault = replaceScheduleDay(mondayAroundTheClock, 2, {
      opensAtMinute: 600,
      closesAtMinute: 1320,
    });
    expect(
      isIntervalWithinWorkingHours(
        tuesdayDefault,
        new Date('2026-12-28T20:00:00.000Z'),
        new Date('2026-12-28T22:00:00.000Z'),
        moscowTimeZone,
      ),
    ).toBe(false);
  });
});
