import { createFileRoute } from '@tanstack/react-router';

function AccountBookingsPage() {
  const { authSession } = Route.useRouteContext();

  return (
    <section className="rounded-card border border-border bg-card p-lg shadow-sm">
      <h2 className="text-lg font-semibold text-foreground">Мои брони</h2>
      <p className="mt-sm text-sm text-muted-foreground">
        Здесь появится список ваших бронирований во всех компаниях с возможностью отмены — это этап
        7. Вы вошли как {authSession.user.phone}.
      </p>
    </section>
  );
}

/**
 * `/account` index route: placeholder for the client bookings list.
 *
 * @remarks See {@link http://localhost:3002/docs/features/auth#frontend | Auth frontend}.
 */
export const Route = createFileRoute('/account/')({
  component: AccountBookingsPage,
});
