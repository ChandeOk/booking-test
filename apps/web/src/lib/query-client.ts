import { QueryClient } from '@tanstack/react-query';

/**
 * Creates the TanStack Query client shared by the whole SPA.
 *
 * @returns Configured QueryClient with prototype-friendly cache defaults.
 * @remarks See {@link http://localhost:3002/docs/contributing#frontend-conventions | Frontend conventions}.
 */
export function createAppQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        retry: 1,
        refetchOnWindowFocus: false,
      },
      mutations: {
        retry: 0,
      },
    },
  });
}

/**
 * Single QueryClient instance shared by React components and TanStack Router `beforeLoad` guards.
 *
 * @remarks See {@link http://localhost:3002/docs/features/auth#frontend | Auth frontend}.
 */
export const appQueryClient = createAppQueryClient();
