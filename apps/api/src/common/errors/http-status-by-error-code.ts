import type { ErrorCode } from '@booking/contracts';
import { HttpStatus } from '@nestjs/common';

/**
 * HTTP status assigned to every domain error code.
 *
 * @remarks Single source of truth for `DomainError` and the exception filter. See {@link http://localhost:3002/docs/api-reference#errors | API errors}.
 */
export const HTTP_STATUS_BY_ERROR_CODE: Record<ErrorCode, number> = {
  VALIDATION_FAILED: HttpStatus.BAD_REQUEST,
  UNAUTHORIZED: HttpStatus.UNAUTHORIZED,
  FORBIDDEN: HttpStatus.FORBIDDEN,
  NOT_FOUND: HttpStatus.NOT_FOUND,
  CONFLICT: HttpStatus.CONFLICT,
  TOO_MANY_REQUESTS: HttpStatus.TOO_MANY_REQUESTS,
  PAYLOAD_TOO_LARGE: HttpStatus.PAYLOAD_TOO_LARGE,
  INTERNAL_ERROR: HttpStatus.INTERNAL_SERVER_ERROR,
  BUSINESS_NOT_FOUND: HttpStatus.NOT_FOUND,
  BUSINESS_SLUG_TAKEN: HttpStatus.CONFLICT,
  HALL_NOT_FOUND: HttpStatus.NOT_FOUND,
  HALL_NAME_TAKEN: HttpStatus.CONFLICT,
  SCHEDULE_INVALID: HttpStatus.UNPROCESSABLE_ENTITY,
  PRICING_RULE_NOT_FOUND: HttpStatus.NOT_FOUND,
  PRICING_RULE_INVALID: HttpStatus.UNPROCESSABLE_ENTITY,
  PRICING_RULE_CONFLICT: HttpStatus.CONFLICT,
  PRICING_RULE_MISSING: HttpStatus.UNPROCESSABLE_ENTITY,
  INVALID_TIME_RANGE: HttpStatus.UNPROCESSABLE_ENTITY,
  BOOKING_NOT_FOUND: HttpStatus.NOT_FOUND,
  BOOKING_SLOT_TAKEN: HttpStatus.CONFLICT,
  BOOKING_OUTSIDE_WORKING_HOURS: HttpStatus.UNPROCESSABLE_ENTITY,
  BOOKING_DURATION_OUT_OF_RANGE: HttpStatus.UNPROCESSABLE_ENTITY,
  INVALID_STATUS_TRANSITION: HttpStatus.CONFLICT,
  OTP_INVALID_CODE: HttpStatus.BAD_REQUEST,
  OTP_EXPIRED: HttpStatus.BAD_REQUEST,
  OTP_TOO_MANY_ATTEMPTS: HttpStatus.TOO_MANY_REQUESTS,
  OTP_RESEND_COOLDOWN: HttpStatus.TOO_MANY_REQUESTS,
  PROMO_CODE_NOT_FOUND: HttpStatus.UNPROCESSABLE_ENTITY,
  PROMO_CODE_INACTIVE: HttpStatus.UNPROCESSABLE_ENTITY,
  PROMO_CODE_EXPIRED: HttpStatus.UNPROCESSABLE_ENTITY,
  PROMO_CODE_LIMIT_REACHED: HttpStatus.UNPROCESSABLE_ENTITY,
  PROMO_CODE_MIN_AMOUNT: HttpStatus.UNPROCESSABLE_ENTITY,
  PROMO_CODE_INVALID: HttpStatus.UNPROCESSABLE_ENTITY,
  PROMO_CODE_TAKEN: HttpStatus.CONFLICT,
  WEBHOOK_ENDPOINT_NOT_FOUND: HttpStatus.NOT_FOUND,
  WEBHOOK_DELIVERY_NOT_FOUND: HttpStatus.NOT_FOUND,
  API_KEY_NOT_FOUND: HttpStatus.NOT_FOUND,
  INVALID_API_KEY: HttpStatus.UNAUTHORIZED,
  IDEMPOTENCY_KEY_REUSED: HttpStatus.CONFLICT,
  IDEMPOTENCY_KEY_REQUIRED: HttpStatus.BAD_REQUEST,
};

/**
 * Maps an HTTP status raised by framework exceptions (for example `NotFoundException` for an unknown route)
 * to a generic API error code.
 *
 * @param httpStatus - HTTP status code of the framework exception.
 * @returns Generic error code for the status; `INTERNAL_ERROR` for 5xx and unknown statuses.
 * @remarks See {@link http://localhost:3002/docs/api-reference#errors | API errors}.
 */
export function getGenericErrorCodeForHttpStatus(httpStatus: number): ErrorCode {
  switch (httpStatus) {
    case HttpStatus.BAD_REQUEST:
      return 'VALIDATION_FAILED';
    case HttpStatus.UNAUTHORIZED:
      return 'UNAUTHORIZED';
    case HttpStatus.FORBIDDEN:
      return 'FORBIDDEN';
    case HttpStatus.NOT_FOUND:
      return 'NOT_FOUND';
    case HttpStatus.CONFLICT:
      return 'CONFLICT';
    case HttpStatus.TOO_MANY_REQUESTS:
      return 'TOO_MANY_REQUESTS';
    case HttpStatus.PAYLOAD_TOO_LARGE:
      return 'PAYLOAD_TOO_LARGE';
    default: {
      if (httpStatus >= HttpStatus.INTERNAL_SERVER_ERROR) {
        return 'INTERNAL_ERROR';
      }
      if (httpStatus >= HttpStatus.BAD_REQUEST) {
        return 'VALIDATION_FAILED';
      }
      return 'INTERNAL_ERROR';
    }
  }
}
