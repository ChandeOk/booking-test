import { createRouter } from '@tanstack/react-router';
import { routeTree } from './routeTree.gen';

/**
 * Application router built from the generated file-based route tree.
 *
 * @remarks See {@link http://localhost:3002/docs/contributing#frontend-conventions | Frontend conventions}.
 */
export const router = createRouter({
  routeTree,
  defaultPreload: 'intent',
  scrollRestoration: true,
});

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
