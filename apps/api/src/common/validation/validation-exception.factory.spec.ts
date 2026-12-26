import { describe, expect, it } from 'vitest';
import { DomainError } from '../errors/domain-error';
import {
  createValidationExceptionFactory,
  mapValidationIssue,
} from './validation-exception.factory';

describe('mapValidationIssue', () => {
  it('joins string and object path segments with dots', () => {
    expect(
      mapValidationIssue({
        path: ['items', { key: 1 }, 'email'],
        message: 'Invalid email address',
      }),
    ).toEqual({ path: 'items.1.email', message: 'Invalid email address' });
  });

  it('returns an empty path for root-level issues', () => {
    expect(mapValidationIssue({ message: 'Invalid value' })).toEqual({
      path: '',
      message: 'Invalid value',
    });
  });
});

describe('createValidationExceptionFactory', () => {
  it('returns a VALIDATION_FAILED DomainError with mapped issues as details', () => {
    const exceptionFactory = createValidationExceptionFactory();
    const exception = exceptionFactory([
      { path: ['phone'], message: 'Invalid phone' },
      { path: ['address', 'city'], message: 'Required' },
    ]);

    expect(exception).toBeInstanceOf(DomainError);
    expect(exception.code).toBe('VALIDATION_FAILED');
    expect(exception.httpStatus).toBe(400);
    expect(exception.message).toBe('Request validation failed');
    expect(exception.details).toEqual([
      { path: 'phone', message: 'Invalid phone' },
      { path: 'address.city', message: 'Required' },
    ]);
  });
});
