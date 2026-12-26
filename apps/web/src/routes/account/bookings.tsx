import { createFileRoute } from '@tanstack/react-router';
import { ClientBookingsPage } from '../../features/client-account/client-bookings-page';

function AccountBookingsRoutePage() {
  return <ClientBookingsPage />;
}

/**
 * `/account/bookings` route: client bookings list across all businesses with filters and cancellation.
 *
 * @remarks The `/account` layout guard requires a session and redirects anonymous visitors to
 * `/login?redirect=/account/bookings`. See {@link http://localhost:3002/docs/features/client-account#frontend | Client account frontend}.
 */
export const Route = createFileRoute('/account/bookings')({
  component: AccountBookingsRoutePage,
});
