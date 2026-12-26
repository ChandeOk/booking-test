import { describe, expect, it } from 'vitest';
import { isUniqueViolation } from './postgres-error';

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
