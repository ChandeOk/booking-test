import { createFileRoute, redirect } from '@tanstack/react-router';

/**
 * `/account` index route: opens the client bookings page (`/account/bookings`).
 *
 * @remarks See {@link http://localhost:3002/docs/features/client-account#frontend | Client account frontend}.
 */
export const Route = createFileRoute('/account/')({
  beforeLoad: () => {
    throw redirect({ to: '/account/bookings' });
  },
});
