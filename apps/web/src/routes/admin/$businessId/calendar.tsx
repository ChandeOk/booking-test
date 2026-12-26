import { createFileRoute } from '@tanstack/react-router';
import { AdminCalendarPage } from '../../../features/bookings/admin-calendar';

function AdminCalendarRoutePage() {
  const { businessId } = Route.useParams();
  return <AdminCalendarPage businessId={businessId} />;
}

/**
 * `/admin/$businessId/calendar` route: unified calendar of all active halls with booking creation,
 * rescheduling and cancellation.
 *
 * @remarks See {@link http://localhost:3002/docs/features/admin-calendar | Admin calendar}.
 */
export const Route = createFileRoute('/admin/$businessId/calendar')({
  component: AdminCalendarRoutePage,
});
