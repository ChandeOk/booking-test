import { createRouter } from '@tanstack/react-router';
import { PageLoadingSkeleton } from './components/layouts/loading-skeletons';
import { appQueryClient } from './lib/query-client';
import type { RouterContext } from './lib/router-context';
import { routeTree } from './routeTree.gen';

function RootPendingPage() {
  return (
    <div className="mx-auto w-full max-w-6xl">
      <PageLoadingSkeleton />
    </div>
  );
}

/**
 * Application router built from the generated file-based route tree with a shared QueryClient in its context,
 * a global pending skeleton and a minimal pending delay to avoid flashing.
 *
 * @remarks The QueryClient in router context is used by `beforeLoad` guards (`ensureQueryData`). See {@link http://localhost:3002/docs/contributing#frontend-conventions | Frontend conventions}.
 */
export const router = createRouter({
  routeTree,
  context: { queryClient: appQueryClient } satisfies RouterContext,
  defaultPreload: 'intent',
  scrollRestoration: true,
  defaultPendingComponent: RootPendingPage,
  defaultPendingMs: 150,
  defaultPendingMinMs: 300,
});

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
