import { ERROR_CODES } from '@booking/contracts';
import { HttpStatus } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { DomainError } from './domain-error';
import {
  getGenericErrorCodeForHttpStatus,
  HTTP_STATUS_BY_ERROR_CODE,
} from './http-status-by-error-code';

describe('HTTP_STATUS_BY_ERROR_CODE', () => {
  it('maps every error code to a valid HTTP error status', () => {
    for (const errorCode of ERROR_CODES) {
      const httpStatus = HTTP_STATUS_BY_ERROR_CODE[errorCode];
      expect(httpStatus, errorCode).toBeGreaterThanOrEqual(400);
      expect(httpStatus, errorCode).toBeLessThan(600);
    }
  });

  it('maps representative domain codes to expected statuses', () => {
    expect(HTTP_STATUS_BY_ERROR_CODE.BOOKING_SLOT_TAKEN).toBe(HttpStatus.CONFLICT);
    expect(HTTP_STATUS_BY_ERROR_CODE.PRICING_RULE_MISSING).toBe(HttpStatus.UNPROCESSABLE_ENTITY);
    expect(HTTP_STATUS_BY_ERROR_CODE.PROMO_CODE_TAKEN).toBe(HttpStatus.CONFLICT);
    expect(HTTP_STATUS_BY_ERROR_CODE.PROMO_CODE_NOT_FOUND).toBe(HttpStatus.UNPROCESSABLE_ENTITY);
    expect(HTTP_STATUS_BY_ERROR_CODE.INVALID_API_KEY).toBe(HttpStatus.UNAUTHORIZED);
    expect(HTTP_STATUS_BY_ERROR_CODE.OTP_TOO_MANY_ATTEMPTS).toBe(HttpStatus.TOO_MANY_REQUESTS);
  });

  it('creates DomainError with code, details and mapped status', () => {
    const domainError = new DomainError('BOOKING_SLOT_TAKEN', 'Slot is already taken', {
      hallId: 'hall-1',
    });

    expect(domainError).toBeInstanceOf(Error);
    expect(domainError.name).toBe('DomainError');
    expect(domainError.code).toBe('BOOKING_SLOT_TAKEN');
    expect(domainError.httpStatus).toBe(HttpStatus.CONFLICT);
    expect(domainError.details).toEqual({ hallId: 'hall-1' });
  });
});

describe('getGenericErrorCodeForHttpStatus', () => {
  it('maps framework HTTP statuses to generic error codes', () => {
    expect(getGenericErrorCodeForHttpStatus(HttpStatus.NOT_FOUND)).toBe('NOT_FOUND');
    expect(getGenericErrorCodeForHttpStatus(HttpStatus.BAD_REQUEST)).toBe('VALIDATION_FAILED');
    expect(getGenericErrorCodeForHttpStatus(HttpStatus.UNAUTHORIZED)).toBe('UNAUTHORIZED');
    expect(getGenericErrorCodeForHttpStatus(HttpStatus.CONFLICT)).toBe('CONFLICT');
    expect(getGenericErrorCodeForHttpStatus(HttpStatus.TOO_MANY_REQUESTS)).toBe(
      'TOO_MANY_REQUESTS',
    );
    expect(getGenericErrorCodeForHttpStatus(HttpStatus.INTERNAL_SERVER_ERROR)).toBe(
      'INTERNAL_ERROR',
    );
    expect(getGenericErrorCodeForHttpStatus(503)).toBe('INTERNAL_ERROR');
    expect(getGenericErrorCodeForHttpStatus(418)).toBe('VALIDATION_FAILED');
  });
});
