import { createDefaultHallSchedule, type HallScheduleDay } from '@booking/contracts';
import { DateTime } from 'luxon';
import { describe, expect, it } from 'vitest';
import { DomainError } from '../../../common/errors/domain-error';
import { calculateAvailableSlots } from './availability';
import { type BookingSlot, doBookingIntervalsOverlap, findConflictingBooking } from './conflicts';
import { validateBookingInterval } from './interval';
import {
  assertBookingIsConfirmed,
  assertBookingStatusTransition,
  getAllowedBookingStatusTransitions,
  isBookingStatusTransitionAllowed,
  isTerminalBookingStatus,
} from './status';

const moscowTimeZone = 'Europe/Moscow';
// 2026-12-28 is Monday; Moscow is UTC+3 (no DST).
const mondayDate = '2026-12-28';

function moscowUtc(localDate: string, hour: number, minute = 0): Date {
  const localDateTime = DateTime.fromISO(
    `${localDate}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00`,
    { zone: moscowTimeZone },
  );
  if (!localDateTime.isValid) {
    throw new Error(`Invalid test date: ${localDate} ${hour}:${minute}`);
  }
  return localDateTime.toUTC().toJSDate();
}

function readErrorCode(runAction: () => unknown): string | undefined {
  try {
    runAction();
  } catch (error) {
    if (error instanceof DomainError) {
      return error.code;
    }
    throw error;
  }
  return undefined;
}

describe('booking interval validation', () => {
  const baseStart = new Date('2026-12-28T07:00:00.000Z');

  it('accepts durations from 30 minutes to 24 hours', () => {
    expect(
      validateBookingInterval(baseStart, new Date('2026-12-28T07:30:00.000Z')).totalMinutes,
    ).toBe(30);
    expect(
      validateBookingInterval(baseStart, new Date('2026-12-28T08:00:00.000Z')).totalMinutes,
    ).toBe(60);
    expect(
      validateBookingInterval(baseStart, new Date('2026-12-29T07:00:00.000Z')).totalMinutes,
    ).toBe(1440);
  });

  it('rejects zero, negative and inverted intervals', () => {
    expect(readErrorCode(() => validateBookingInterval(baseStart, baseStart))).toBe(
      'INVALID_TIME_RANGE',
    );
    expect(
      readErrorCode(() => validateBookingInterval(baseStart, new Date('2026-12-28T06:59:00.000Z'))),
    ).toBe('INVALID_TIME_RANGE');
  });

  it('rejects intervals not aligned to whole minutes', () => {
    expect(
      readErrorCode(() =>
        validateBookingInterval(
          new Date('2026-12-28T07:00:30.000Z'),
          new Date('2026-12-28T08:00:30.000Z'),
        ),
      ),
    ).toBe('INVALID_TIME_RANGE');
  });

  it('rejects too short and too long bookings', () => {
    expect(
      readErrorCode(() => validateBookingInterval(baseStart, new Date('2026-12-28T07:29:00.000Z'))),
    ).toBe('BOOKING_DURATION_OUT_OF_RANGE');
    expect(
      readErrorCode(() => validateBookingInterval(baseStart, new Date('2026-12-29T07:01:00.000Z'))),
    ).toBe('BOOKING_DURATION_OUT_OF_RANGE');
  });
});

describe('booking overlap detection', () => {
  const hallA = 'hall-a';
  const hallB = 'hall-b';

  function slot(
    bookingSlot: Partial<BookingSlot> & Pick<BookingSlot, 'id' | 'startsAt' | 'endsAt'>,
  ): BookingSlot {
    return { hallId: hallA, status: 'confirmed', ...bookingSlot };
  }

  it('detects full, partial and nested overlaps', () => {
    const target = {
      hallId: hallA,
      startsAt: new Date('2026-12-28T10:00:00.000Z'),
      endsAt: new Date('2026-12-28T12:00:00.000Z'),
    };
    const fullOverlap = slot({
      id: 'full',
      startsAt: new Date('2026-12-28T10:00:00.000Z'),
      endsAt: new Date('2026-12-28T12:00:00.000Z'),
    });
    const partialRight = slot({
      id: 'right',
      startsAt: new Date('2026-12-28T11:30:00.000Z'),
      endsAt: new Date('2026-12-28T13:00:00.000Z'),
    });
    const partialLeft = slot({
      id: 'left',
      startsAt: new Date('2026-12-28T09:00:00.000Z'),
      endsAt: new Date('2026-12-28T10:30:00.000Z'),
    });
    const nested = slot({
      id: 'nested',
      startsAt: new Date('2026-12-28T10:30:00.000Z'),
      endsAt: new Date('2026-12-28T11:00:00.000Z'),
    });

    expect(doBookingIntervalsOverlap(target, fullOverlap)).toBe(true);
    expect(findConflictingBooking(target, [fullOverlap])?.id).toBe('full');
    expect(findConflictingBooking(target, [partialRight])?.id).toBe('right');
    expect(findConflictingBooking(target, [partialLeft])?.id).toBe('left');
    expect(findConflictingBooking(target, [nested])?.id).toBe('nested');
    // The candidate itself can be nested inside an existing booking, too.
    expect(
      findConflictingBooking({ hallId: hallA, startsAt: nested.startsAt, endsAt: nested.endsAt }, [
        slot({ id: 'big', startsAt: target.startsAt, endsAt: target.endsAt }),
      ])?.id,
    ).toBe('big');
  });

  it('does not treat touching boundaries as an overlap', () => {
    const bookingBefore = slot({
      id: 'before',
      startsAt: new Date('2026-12-28T10:00:00.000Z'),
      endsAt: new Date('2026-12-28T11:00:00.000Z'),
    });
    const bookingAfter = slot({
      id: 'after',
      startsAt: new Date('2026-12-28T11:00:00.000Z'),
      endsAt: new Date('2026-12-28T12:00:00.000Z'),
    });

    expect(
      findConflictingBooking(
        {
          hallId: hallA,
          startsAt: new Date('2026-12-28T11:00:00.000Z'),
          endsAt: new Date('2026-12-28T12:00:00.000Z'),
        },
        [bookingBefore],
      ),
    ).toBeUndefined();
    expect(
      findConflictingBooking(
        {
          hallId: hallA,
          startsAt: new Date('2026-12-28T10:00:00.000Z'),
          endsAt: new Date('2026-12-28T11:00:00.000Z'),
        },
        [bookingAfter],
      ),
    ).toBeUndefined();
    expect(doBookingIntervalsOverlap(bookingBefore, bookingAfter)).toBe(false);
  });

  it('ignores other halls and non-confirmed statuses', () => {
    const candidate = {
      hallId: hallA,
      startsAt: new Date('2026-12-28T10:00:00.000Z'),
      endsAt: new Date('2026-12-28T11:00:00.000Z'),
    };
    const sameTime = { startsAt: candidate.startsAt, endsAt: candidate.endsAt };

    expect(
      findConflictingBooking(candidate, [slot({ id: 'other-hall', hallId: hallB, ...sameTime })]),
    ).toBeUndefined();
    expect(
      findConflictingBooking(candidate, [
        slot({ id: 'cancelled', status: 'cancelled', ...sameTime }),
        slot({ id: 'completed', status: 'completed', ...sameTime }),
        slot({ id: 'no-show', status: 'no_show', ...sameTime }),
      ]),
    ).toBeUndefined();
    expect(
      findConflictingBooking(candidate, [
        slot({ id: 'confirmed', status: 'confirmed', ...sameTime }),
      ])?.id,
    ).toBe('confirmed');
  });

  it('excludes the rescheduled booking itself but still finds other conflicts', () => {
    const candidate = {
      hallId: hallA,
      startsAt: new Date('2026-12-28T10:30:00.000Z'),
      endsAt: new Date('2026-12-28T11:30:00.000Z'),
    };
    const ownPreviousSlot = slot({
      id: 'own',
      startsAt: new Date('2026-12-28T10:00:00.000Z'),
      endsAt: new Date('2026-12-28T11:00:00.000Z'),
    });
    const anotherBooking = slot({
      id: 'another',
      startsAt: new Date('2026-12-28T11:15:00.000Z'),
      endsAt: new Date('2026-12-28T12:00:00.000Z'),
    });

    expect(
      findConflictingBooking(candidate, [ownPreviousSlot], { excludeBookingId: 'own' }),
    ).toBeUndefined();
    expect(
      findConflictingBooking(candidate, [ownPreviousSlot, anotherBooking], {
        excludeBookingId: 'own',
      })?.id,
    ).toBe('another');
  });

  it('treats a cancelled booking as a freed slot', () => {
    const candidate = {
      hallId: hallA,
      startsAt: new Date('2026-12-28T10:00:00.000Z'),
      endsAt: new Date('2026-12-28T11:00:00.000Z'),
    };
    const booking = slot({
      id: 'booking',
      startsAt: candidate.startsAt,
      endsAt: candidate.endsAt,
    });
    expect(findConflictingBooking(candidate, [booking])?.id).toBe('booking');

    const cancelledBooking: BookingSlot = { ...booking, status: 'cancelled' };
    expect(findConflictingBooking(candidate, [cancelledBooking])).toBeUndefined();
  });
});

describe('booking status model', () => {
  it('allows confirmed → completed | cancelled | no_show only', () => {
    expect(isBookingStatusTransitionAllowed('confirmed', 'completed')).toBe(true);
    expect(isBookingStatusTransitionAllowed('confirmed', 'cancelled')).toBe(true);
    expect(isBookingStatusTransitionAllowed('confirmed', 'no_show')).toBe(true);
    expect(isBookingStatusTransitionAllowed('confirmed', 'confirmed')).toBe(false);
    expect(getAllowedBookingStatusTransitions('confirmed')).toEqual([
      'completed',
      'cancelled',
      'no_show',
    ]);
  });

  it('treats cancelled, completed and no_show as terminal', () => {
    for (const terminalStatus of ['cancelled', 'completed', 'no_show'] as const) {
      expect(isTerminalBookingStatus(terminalStatus)).toBe(true);
      expect(getAllowedBookingStatusTransitions(terminalStatus)).toEqual([]);
      expect(isBookingStatusTransitionAllowed(terminalStatus, 'confirmed')).toBe(false);
      expect(isBookingStatusTransitionAllowed(terminalStatus, 'cancelled')).toBe(false);
    }
    expect(isTerminalBookingStatus('confirmed')).toBe(false);
  });

  it('throws INVALID_STATUS_TRANSITION for disallowed transitions and non-confirmed actions', () => {
    expect(() => assertBookingStatusTransition('confirmed', 'cancelled')).not.toThrow();
    expect(() => assertBookingStatusTransition('cancelled', 'confirmed')).toThrowError(
      expect.objectContaining({ code: 'INVALID_STATUS_TRANSITION', httpStatus: 409 }),
    );
    expect(() => assertBookingStatusTransition('completed', 'completed')).toThrowError(
      expect.objectContaining({ code: 'INVALID_STATUS_TRANSITION' }),
    );
    expect(() => assertBookingIsConfirmed('confirmed', 'rescheduled')).not.toThrow();
    expect(() => assertBookingIsConfirmed('cancelled', 'rescheduled')).toThrowError(
      expect.objectContaining({ code: 'INVALID_STATUS_TRANSITION', httpStatus: 409 }),
    );
    expect(() => assertBookingIsConfirmed('no_show', 'cancelled')).toThrowError(
      expect.objectContaining({ code: 'INVALID_STATUS_TRANSITION', httpStatus: 409 }),
    );
  });
});

describe('available slots calculation', () => {
  const defaultDays = createDefaultHallSchedule().days;
  const mondayRange = {
    rangeStart: moscowUtc(mondayDate, 0),
    rangeEnd: moscowUtc('2026-12-29', 0),
  };

  function freeLocalIntervals(freeIntervals: readonly { from: Date; to: Date }[]): string[] {
    return freeIntervals.map(
      (freeInterval) =>
        `${freeInterval.from.toISOString().slice(11, 16)}–${freeInterval.to.toISOString().slice(11, 16)}Z`,
    );
  }

  it('returns the whole working window for an empty day', () => {
    const freeIntervals = calculateAvailableSlots({
      scheduleDays: defaultDays,
      businessTimeZone: moscowTimeZone,
      ...mondayRange,
      busyIntervals: [],
    });

    expect(freeIntervals).toEqual([
      { from: new Date('2026-12-28T07:00:00.000Z'), to: new Date('2026-12-28T19:00:00.000Z') },
    ]);
  });

  it('returns no intervals for a closed day', () => {
    const sundayOffDays = defaultDays.map((scheduleDay) =>
      scheduleDay.dayOfWeek === 7 ? { ...scheduleDay, isWorking: false } : scheduleDay,
    );
    const freeIntervals = calculateAvailableSlots({
      scheduleDays: sundayOffDays,
      businessTimeZone: moscowTimeZone,
      rangeStart: moscowUtc('2026-12-27', 0),
      rangeEnd: moscowUtc('2026-12-28', 0),
      busyIntervals: [],
    });

    expect(freeIntervals).toEqual([]);
  });

  it('splits the working window around several bookings', () => {
    const freeIntervals = calculateAvailableSlots({
      scheduleDays: defaultDays,
      businessTimeZone: moscowTimeZone,
      ...mondayRange,
      busyIntervals: [
        { startsAt: moscowUtc(mondayDate, 11), endsAt: moscowUtc(mondayDate, 12) },
        { startsAt: moscowUtc(mondayDate, 15), endsAt: moscowUtc(mondayDate, 16) },
      ],
    });

    expect(freeLocalIntervals(freeIntervals)).toEqual([
      '07:00–08:00Z',
      '09:00–12:00Z',
      '13:00–19:00Z',
    ]);
  });

  it('merges adjacent bookings and leaves no zero-length gap between them', () => {
    const freeIntervals = calculateAvailableSlots({
      scheduleDays: defaultDays,
      businessTimeZone: moscowTimeZone,
      ...mondayRange,
      busyIntervals: [
        { startsAt: moscowUtc(mondayDate, 11), endsAt: moscowUtc(mondayDate, 12) },
        { startsAt: moscowUtc(mondayDate, 12), endsAt: moscowUtc(mondayDate, 13) },
      ],
    });

    expect(freeLocalIntervals(freeIntervals)).toEqual(['07:00–08:00Z', '10:00–19:00Z']);
  });

  it('trims free intervals at opening and closing edges and ignores busy intervals outside working hours', () => {
    const freeIntervals = calculateAvailableSlots({
      scheduleDays: defaultDays,
      businessTimeZone: moscowTimeZone,
      ...mondayRange,
      busyIntervals: [
        { startsAt: moscowUtc(mondayDate, 8), endsAt: moscowUtc(mondayDate, 9) },
        { startsAt: moscowUtc(mondayDate, 22), endsAt: moscowUtc(mondayDate, 23) },
        { startsAt: moscowUtc(mondayDate, 10), endsAt: moscowUtc(mondayDate, 10, 30) },
        { startsAt: moscowUtc(mondayDate, 21, 30), endsAt: moscowUtc(mondayDate, 22) },
      ],
    });

    expect(freeLocalIntervals(freeIntervals)).toEqual(['07:30–18:30Z']);
  });

  it('merges overlapping bookings and clamps the requested mid-day range', () => {
    const freeIntervals = calculateAvailableSlots({
      scheduleDays: defaultDays,
      businessTimeZone: moscowTimeZone,
      rangeStart: moscowUtc(mondayDate, 11),
      rangeEnd: moscowUtc(mondayDate, 14),
      busyIntervals: [
        { startsAt: moscowUtc(mondayDate, 11, 30), endsAt: moscowUtc(mondayDate, 12, 30) },
        { startsAt: moscowUtc(mondayDate, 12), endsAt: moscowUtc(mondayDate, 13) },
      ],
    });

    expect(freeLocalIntervals(freeIntervals)).toEqual(['08:00–08:30Z', '10:00–11:00Z']);
  });

  it('returns no intervals when the whole working day is busy', () => {
    const freeIntervals = calculateAvailableSlots({
      scheduleDays: defaultDays,
      businessTimeZone: moscowTimeZone,
      ...mondayRange,
      busyIntervals: [{ startsAt: moscowUtc(mondayDate, 9), endsAt: moscowUtc(mondayDate, 23) }],
    });

    expect(freeIntervals).toEqual([]);
  });

  it('merges touching free intervals across midnight for around-the-clock schedules', () => {
    const aroundTheClockDays: HallScheduleDay[] = defaultDays.map((scheduleDay) => ({
      ...scheduleDay,
      opensAtMinute: 0,
      closesAtMinute: 1440,
    }));
    const freeIntervals = calculateAvailableSlots({
      scheduleDays: aroundTheClockDays,
      businessTimeZone: moscowTimeZone,
      rangeStart: moscowUtc(mondayDate, 0),
      rangeEnd: moscowUtc('2026-12-30', 0),
      busyIntervals: [],
    });

    expect(freeIntervals).toEqual([
      { from: moscowUtc(mondayDate, 0), to: moscowUtc('2026-12-30', 0) },
    ]);
  });

  it('rejects an inverted or too long range', () => {
    expect(
      readErrorCode(() =>
        calculateAvailableSlots({
          scheduleDays: defaultDays,
          businessTimeZone: moscowTimeZone,
          rangeStart: moscowUtc(mondayDate, 10),
          rangeEnd: moscowUtc(mondayDate, 10),
          busyIntervals: [],
        }),
      ),
    ).toBe('INVALID_TIME_RANGE');
    expect(
      readErrorCode(() =>
        calculateAvailableSlots({
          scheduleDays: defaultDays,
          businessTimeZone: moscowTimeZone,
          rangeStart: moscowUtc(mondayDate, 0),
          rangeEnd: moscowUtc('2028-12-30', 0),
          busyIntervals: [],
        }),
      ),
    ).toBe('INVALID_TIME_RANGE');
  });
});
