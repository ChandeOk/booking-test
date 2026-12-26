import type { ErrorCode } from '@booking/contracts';
import { HTTP_STATUS_BY_ERROR_CODE } from './http-status-by-error-code';

/**
 * Expected domain error with a machine-readable code, optional details and the HTTP status
 * derived from {@link HTTP_STATUS_BY_ERROR_CODE}.
 *
 * @remarks Throw it from services and guards; `ApiExceptionFilter` converts it into the uniform
 * `{ code, message, details?, requestId }` response. See {@link http://localhost:3002/docs/api-reference#errors | API errors}.
 */
export class DomainError extends Error {
  readonly code: ErrorCode;
  readonly details: unknown;
  readonly httpStatus: number;

  /**
   * Creates a domain error.
   *
   * @param code - Machine-readable error code from `@booking/contracts`.
   * @param message - Human-readable message for logs and API clients.
   * @param details - Optional structured details (for example validation issues).
   * @remarks See {@link http://localhost:3002/docs/api-reference#errors | API errors}.
   */
  constructor(code: ErrorCode, message: string, details?: unknown) {
    super(message);
    this.name = 'DomainError';
    this.code = code;
    this.details = details;
    this.httpStatus = HTTP_STATUS_BY_ERROR_CODE[code];
  }
}
