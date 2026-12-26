import type { QueryClient } from '@tanstack/react-query';

/**
 * Typed router context shared with `beforeLoad` guards.
 *
 * @remarks Contains the shared QueryClient so guards can call `ensureQueryData`. See {@link http://localhost:3002/docs/features/auth#frontend | Auth frontend}.
 */
export interface RouterContext {
  readonly queryClient: QueryClient;
}
