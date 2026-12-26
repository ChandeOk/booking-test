import { describe, expect, it } from 'vitest';
import { DomainError } from '../errors/domain-error';
import { businessTimeToUtc, getIsoWeekday, getMinuteOfDay, toBusinessDateTime } from './time';

describe('time helpers (Luxon, business timezone)', () => {
  it('converts an instant into the business timezone', () => {
    const businessDateTime = toBusinessDateTime('2026-12-26T22:30:00.000Z', 'Europe/Moscow');

    expect(businessDateTime.zoneName).toBe('Europe/Moscow');
    expect(businessDateTime.toISO()).toBe('2026-12-27T01:30:00.000+03:00');
  });

  it('computes ISO weekday and minute of day across the midnight boundary', () => {
    expect(getIsoWeekday('2026-12-26T22:30:00.000Z', 'Europe/Moscow')).toBe(7);
    expect(getMinuteOfDay('2026-12-26T22:30:00.000Z', 'Europe/Moscow')).toBe(90);
    expect(getIsoWeekday('2026-12-26T20:59:59.000Z', 'Europe/Moscow')).toBe(6);
  });

  it('accepts an ISO instant with a numeric offset', () => {
    expect(toBusinessDateTime('2026-12-27T01:30:00+03:00', 'Europe/Moscow').toUTC().toISO()).toBe(
      '2026-12-26T22:30:00.000Z',
    );
  });

  it('converts local business time into a UTC instant', () => {
    expect(businessTimeToUtc('2026-12-27', 90, 'Europe/Moscow').toISOString()).toBe(
      '2026-12-26T22:30:00.000Z',
    );
    expect(businessTimeToUtc('2026-12-27', 1440, 'Europe/Moscow').toISOString()).toBe(
      '2026-12-27T21:00:00.000Z',
    );
  });

  it('handles DST transitions in Europe/Berlin', () => {
    expect(businessTimeToUtc('2026-03-29', 180, 'Europe/Berlin').toISOString()).toBe(
      '2026-03-29T01:00:00.000Z',
    );
    expect(businessTimeToUtc('2026-10-25', 180, 'Europe/Berlin').toISOString()).toBe(
      '2026-10-25T02:00:00.000Z',
    );
  });

  it('rejects an invalid timezone or instant with INVALID_TIME_RANGE', () => {
    let thrownError: unknown;
    try {
      toBusinessDateTime('2026-12-26T22:30:00.000Z', 'Mars/Olympus');
    } catch (error) {
      thrownError = error;
    }

    expect(thrownError).toBeInstanceOf(DomainError);
    expect((thrownError as DomainError).code).toBe('INVALID_TIME_RANGE');

    expect(() => businessTimeToUtc('not-a-date', 60, 'Europe/Moscow')).toThrow(DomainError);
    expect(() => businessTimeToUtc('2026-12-27', 1441, 'Europe/Moscow')).toThrow(DomainError);
  });
});
