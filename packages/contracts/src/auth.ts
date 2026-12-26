import { z } from 'zod';
import { businessMembershipSchema } from './business.js';
import {
  isoDateTimeSchema,
  otpCodeSchema,
  phoneInputSchema,
  phoneSchema,
  uuidSchema,
} from './common.js';

/**
 * Request body of `POST /api/auth/otp/request`.
 *
 * @remarks `phone` accepts raw user input and is normalized to `+7XXXXXXXXXX`. See {@link http://localhost:3002/docs/features/auth | Authentication}.
 */
export const requestOtpSchema = z.object({
  phone: phoneInputSchema,
});

/**
 * Input of `POST /api/auth/otp/request`.
 *
 * @remarks See {@link http://localhost:3002/docs/features/auth | Authentication}.
 */
export type RequestOtpInput = z.infer<typeof requestOtpSchema>;

/**
 * Response body of `POST /api/auth/otp/request`.
 *
 * @remarks See {@link http://localhost:3002/docs/features/auth | Authentication}.
 */
export const requestOtpResponseSchema = z.object({
  expiresAt: isoDateTimeSchema,
  resendAfterSeconds: z.number().int().positive(),
});

/**
 * Response body of `POST /api/auth/otp/request`.
 *
 * @remarks See {@link http://localhost:3002/docs/features/auth | Authentication}.
 */
export type RequestOtpResponse = z.infer<typeof requestOtpResponseSchema>;

/**
 * Request body of `POST /api/auth/otp/verify`.
 *
 * @remarks `phone` is normalized to `+7XXXXXXXXXX`; `code` is exactly 4 digits. See {@link http://localhost:3002/docs/features/auth | Authentication}.
 */
export const verifyOtpSchema = z.object({
  phone: phoneInputSchema,
  code: otpCodeSchema,
});

/**
 * Input of `POST /api/auth/otp/verify`.
 *
 * @remarks See {@link http://localhost:3002/docs/features/auth | Authentication}.
 */
export type VerifyOtpInput = z.infer<typeof verifyOtpSchema>;

/**
 * Public user profile returned by the auth endpoints.
 *
 * @remarks See {@link http://localhost:3002/docs/features/auth | Authentication}.
 */
export const authUserSchema = z.object({
  id: uuidSchema,
  phone: phoneSchema,
  name: z.string().nullable(),
});

/**
 * Public user profile.
 *
 * @remarks See {@link http://localhost:3002/docs/features/auth | Authentication}.
 */
export type AuthUser = z.infer<typeof authUserSchema>;

/**
 * Session payload returned by `POST /api/auth/otp/verify` and `GET /api/auth/me`.
 *
 * @remarks See {@link http://localhost:3002/docs/features/auth | Authentication}.
 */
export const authSessionSchema = z.object({
  user: authUserSchema,
  memberships: z.array(businessMembershipSchema),
});

/**
 * Session payload returned by `POST /api/auth/otp/verify` and `GET /api/auth/me`.
 *
 * @remarks See {@link http://localhost:3002/docs/features/auth | Authentication}.
 */
export type AuthSession = z.infer<typeof authSessionSchema>;
