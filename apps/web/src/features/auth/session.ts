import {
  type AuthSession,
  type RequestOtpResponse,
  requestOtpSchema,
  verifyOtpSchema,
} from '@booking/contracts';
import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiRequestError, apiFetch } from '../../lib/api-client';

/**
 * Query key of the current auth session.
 *
 * @remarks See {@link http://localhost:3002/docs/features/auth#frontend | Auth frontend}.
 */
export const sessionQueryKey = ['auth', 'session'] as const;

/**
 * Loads the current session from `GET /api/auth/me`; resolves to `null` when the user is not signed in.
 *
 * @returns Session payload (`{ user, memberships }`) or `null` for `401 UNAUTHORIZED`.
 * @throws {ApiRequestError} For any other API or network error.
 * @remarks See {@link http://localhost:3002/docs/features/auth#frontend | Auth frontend}.
 */
export async function fetchCurrentSession(): Promise<AuthSession | null> {
  try {
    return await apiFetch<AuthSession>('/api/auth/me');
  } catch (error) {
    if (error instanceof ApiRequestError && error.status === 401) {
      return null;
    }
    throw error;
  }
}

/**
 * TanStack Query options of the current session, shared by `useSession` and router `beforeLoad` guards.
 *
 * @returns Query options with key `['auth', 'session']`.
 * @remarks See {@link http://localhost:3002/docs/features/auth#frontend | Auth frontend}.
 */
export function sessionQueryOptions() {
  return queryOptions({
    queryKey: sessionQueryKey,
    queryFn: fetchCurrentSession,
    staleTime: 60_000,
  });
}

/**
 * Hook that returns the current auth session (`data` is `AuthSession | null | undefined` while loading).
 *
 * @returns TanStack Query result of the current session.
 * @remarks See {@link http://localhost:3002/docs/features/auth#frontend | Auth frontend}.
 */
export function useSession() {
  return useQuery(sessionQueryOptions());
}

/**
 * Mutation hook that requests an OTP code for a Russian phone number.
 *
 * @returns Mutation accepting the phone in any Russian format; `mutateAsync` resolves to `{ expiresAt, resendAfterSeconds }`.
 * @remarks See {@link http://localhost:3002/docs/features/auth#flow | OTP flow}.
 */
export function useRequestOtp() {
  return useMutation({
    mutationFn: (phone: string) =>
      apiFetch<RequestOtpResponse>('/api/auth/otp/request', {
        method: 'POST',
        body: JSON.stringify(requestOtpSchema.parse({ phone })),
      }),
  });
}

/**
 * Mutation hook that verifies the OTP code, stores the returned session in the Query cache and sets the `session` cookie.
 *
 * @returns Mutation accepting `{ phone, code }`; `mutateAsync` resolves to `AuthSession`.
 * @remarks See {@link http://localhost:3002/docs/features/auth#flow | OTP flow}.
 */
export function useVerifyOtp() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (verificationInput: { phone: string; code: string }) =>
      apiFetch<AuthSession>('/api/auth/otp/verify', {
        method: 'POST',
        body: JSON.stringify(verifyOtpSchema.parse(verificationInput)),
      }),
    onSuccess: (authSession) => {
      queryClient.setQueryData(sessionQueryKey, authSession);
    },
  });
}

/**
 * Calls `POST /api/auth/logout` and clears the session cookie on the server.
 *
 * @remarks See {@link http://localhost:3002/docs/features/auth#session | Session cookie}.
 */
export async function logoutSession(): Promise<void> {
  await apiFetch<void>('/api/auth/logout', { method: 'POST' });
}

/**
 * Mutation hook that logs the user out, clears the Query cache and marks the session as `null`.
 *
 * @returns Logout mutation (`mutate()` takes no arguments).
 * @remarks See {@link http://localhost:3002/docs/features/auth#frontend | Auth frontend}.
 */
export function useLogout() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => logoutSession(),
    onSettled: () => {
      queryClient.clear();
      queryClient.setQueryData(sessionQueryKey, null);
    },
  });
}
