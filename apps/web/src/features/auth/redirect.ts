import type { AuthSession } from '@booking/contracts';

/**
 * Checks that a redirect target is a safe internal path.
 *
 * @param redirectPath - Candidate `redirect` query value.
 * @returns `true` for paths starting with a single `/` (external URLs and protocol-relative `//host` are rejected).
 * @remarks See {@link http://localhost:3002/docs/features/auth#frontend | Auth frontend}.
 */
export function isSafeRedirectPath(redirectPath: string | undefined): redirectPath is string {
  if (redirectPath === undefined) {
    return false;
  }
  if (!redirectPath.startsWith('/') || redirectPath.startsWith('//')) {
    return false;
  }
  if (redirectPath.startsWith('/\\')) {
    return false;
  }
  return true;
}

/**
 * Chooses where to navigate after a successful sign-in.
 *
 * @param redirectPath - Safe internal `redirect` query value, when present.
 * @param authSession - Session returned by `POST /api/auth/otp/verify`.
 * @returns `redirectPath` when it is safe; otherwise `/admin` for a business member or `/onboarding` for a user without memberships.
 * @remarks Safe redirect has priority for every user. See {@link http://localhost:3002/docs/features/auth#frontend | Auth frontend}.
 */
export function resolvePostLoginPath(
  redirectPath: string | undefined,
  authSession: AuthSession,
): string {
  if (isSafeRedirectPath(redirectPath)) {
    return redirectPath;
  }
  if (authSession.memberships.length > 0) {
    return '/admin';
  }
  return '/onboarding';
}
