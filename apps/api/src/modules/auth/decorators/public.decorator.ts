import { SetMetadata } from '@nestjs/common';

/**
 * Metadata key read by the global `AuthGuard` to skip the session check.
 *
 * @remarks See {@link http://localhost:3002/docs/features/auth#public-routes | Public routes}.
 */
export const IS_PUBLIC_KEY = 'auth:isPublic';

/**
 * Marks a controller or route handler as public: the global `AuthGuard` lets the request through without a session.
 *
 * @returns NestJS metadata decorator.
 * @remarks Apply to `/api/health`, OTP endpoints, logout and future public booking routes. See {@link http://localhost:3002/docs/features/auth#public-routes | Public routes}.
 */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
