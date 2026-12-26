import { createRouter } from '@tanstack/react-router';
import { appQueryClient } from './lib/query-client';
import type { RouterContext } from './lib/router-context';
import { routeTree } from './routeTree.gen';

/**
 * Application router built from the generated file-based route tree with a shared QueryClient in its context.
 *
 * @remarks The QueryClient in router context is used by `beforeLoad` guards (`ensureQueryData`). See {@link http://localhost:3002/docs/contributing#frontend-conventions | Frontend conventions}.
 */
export const router = createRouter({
  routeTree,
  context: { queryClient: appQueryClient } satisfies RouterContext,
  defaultPreload: 'intent',
  scrollRestoration: true,
});

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
