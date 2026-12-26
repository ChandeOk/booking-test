import { describe, expect, it } from 'vitest';
import { isExclusionViolation, isUniqueViolation } from './postgres-error';

describe('isUniqueViolation', () => {
  it('detects a unique violation wrapped by DrizzleQueryError', () => {
    const postgresError = Object.assign(new Error('duplicate key value'), {
      code: '23505',
      constraint: 'businesses_slug_unique',
    });
    const drizzleError = new Error('Failed query', { cause: postgresError });

    expect(isUniqueViolation(drizzleError, 'businesses_slug_unique')).toBe(true);
    expect(isUniqueViolation(drizzleError, 'halls_business_lower_name_unique')).toBe(false);
    expect(isUniqueViolation(drizzleError)).toBe(true);
  });

  it('ignores other database errors and non-error values', () => {
    const otherPostgresError = Object.assign(new Error('foreign key violation'), {
      code: '23503',
      constraint: 'halls_business_id_businesses_id_fk',
    });

    expect(isUniqueViolation(otherPostgresError, 'halls_business_lower_name_unique')).toBe(false);
    expect(isUniqueViolation(new Error('plain'), 'businesses_slug_unique')).toBe(false);
    expect(isUniqueViolation(null)).toBe(false);
    expect(isUniqueViolation('23505')).toBe(false);
  });
});

describe('isExclusionViolation', () => {
  it('detects a booking overlap rejection wrapped by DrizzleQueryError', () => {
    const postgresError = Object.assign(
      new Error('conflicting key value violates exclusion constraint'),
      {
        code: '23P01',
        constraint: 'bookings_hall_no_overlap',
      },
    );
    const drizzleError = new Error('Failed query', { cause: postgresError });

    expect(isExclusionViolation(drizzleError, 'bookings_hall_no_overlap')).toBe(true);
    expect(isExclusionViolation(drizzleError, 'other_constraint')).toBe(false);
    expect(isExclusionViolation(drizzleError)).toBe(true);
    expect(isExclusionViolation(new Error('plain'), 'bookings_hall_no_overlap')).toBe(false);
    expect(isExclusionViolation(postgresError)).toBe(true);
  });
});
