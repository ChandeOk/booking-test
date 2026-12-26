import { z } from 'zod';

/**
 * Machine-readable error codes shared by the API, the web app and integrations.
 *
 * @remarks Every code is mapped to an HTTP status in `apps/api/src/common/errors/http-status-by-error-code.ts`. See {@link http://localhost:3002/docs/api-reference#errors | API errors}.
 */
export const ERROR_CODES = [
  'VALIDATION_FAILED',
  'UNAUTHORIZED',
  'FORBIDDEN',
  'NOT_FOUND',
  'CONFLICT',
  'TOO_MANY_REQUESTS',
  'PAYLOAD_TOO_LARGE',
  'INTERNAL_ERROR',
  'BUSINESS_NOT_FOUND',
  'BUSINESS_SLUG_TAKEN',
  'HALL_NOT_FOUND',
  'HALL_NAME_TAKEN',
  'SCHEDULE_INVALID',
  'PRICING_RULE_NOT_FOUND',
  'PRICING_RULE_INVALID',
  'PRICING_RULE_CONFLICT',
  'PRICING_RULE_MISSING',
  'INVALID_TIME_RANGE',
  'BOOKING_NOT_FOUND',
  'BOOKING_SLOT_TAKEN',
  'BOOKING_OUTSIDE_WORKING_HOURS',
  'BOOKING_DURATION_OUT_OF_RANGE',
  'INVALID_STATUS_TRANSITION',
  'OTP_INVALID_CODE',
  'OTP_EXPIRED',
  'OTP_TOO_MANY_ATTEMPTS',
  'OTP_RESEND_COOLDOWN',
  'PROMO_CODE_NOT_FOUND',
  'PROMO_CODE_INACTIVE',
  'PROMO_CODE_EXPIRED',
  'PROMO_CODE_LIMIT_REACHED',
  'PROMO_CODE_MIN_AMOUNT',
  'PROMO_CODE_INVALID',
  'PROMO_CODE_TAKEN',
  'WEBHOOK_ENDPOINT_NOT_FOUND',
  'WEBHOOK_DELIVERY_NOT_FOUND',
  'API_KEY_NOT_FOUND',
  'INVALID_API_KEY',
  'IDEMPOTENCY_KEY_REUSED',
  'IDEMPOTENCY_KEY_REQUIRED',
] as const;

/**
 * Zod schema of {@link ERROR_CODES}.
 *
 * @remarks See {@link http://localhost:3002/docs/api-reference#errors | API errors}.
 */
export const errorCodeSchema = z.enum(ERROR_CODES);

/**
 * Union type of all API error codes.
 *
 * @remarks See {@link http://localhost:3002/docs/api-reference#errors | API errors}.
 */
export type ErrorCode = z.infer<typeof errorCodeSchema>;

/**
 * Single validation issue converted from a Standard Schema issue.
 *
 * @remarks See {@link http://localhost:3002/docs/api-reference#validation | Validation}.
 */
export const validationIssueSchema = z.object({
  path: z.string(),
  message: z.string(),
});

/**
 * Validation issue with a dotted path to the invalid field.
 *
 * @remarks See {@link http://localhost:3002/docs/api-reference#validation | Validation}.
 */
export type ValidationIssue = z.infer<typeof validationIssueSchema>;

/**
 * Details payload of the `VALIDATION_FAILED` error.
 *
 * @remarks See {@link http://localhost:3002/docs/api-reference#validation | Validation}.
 */
export const validationErrorDetailsSchema = z.array(validationIssueSchema);

/**
 * Uniform API error envelope returned by the global exception filter.
 *
 * @remarks See {@link http://localhost:3002/docs/api-reference#errors | API errors}.
 */
export const apiErrorSchema = z.object({
  code: errorCodeSchema,
  message: z.string(),
  details: z.unknown().optional(),
  requestId: z.string(),
});

/**
 * Uniform API error envelope returned by the global exception filter.
 *
 * @remarks See {@link http://localhost:3002/docs/api-reference#errors | API errors}.
 */
export type ApiError = z.infer<typeof apiErrorSchema>;
