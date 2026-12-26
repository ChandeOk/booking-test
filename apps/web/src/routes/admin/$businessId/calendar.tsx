import { createFileRoute, Link } from '@tanstack/react-router';
import { buttonClassName } from '../../../components/ui';

function CalendarStubPage() {
  const { businessId } = Route.useParams();

  return (
    <section className="rounded-card border border-border bg-card p-lg shadow-sm">
      <p className="text-xs font-semibold tracking-wide text-primary uppercase">Календарь</p>
      <h2 className="mt-xs text-lg font-semibold text-foreground">Календарь и брони</h2>
      <p className="mt-sm text-sm text-muted-foreground">
        Единый календарь всех залов, создание броней администратором и проверка пересечений появятся
        в этапе 6. А пока можно настроить залы, расписание и базовый тариф.
      </p>
      <Link
        to="/admin/$businessId/halls"
        params={{ businessId }}
        className={buttonClassName({ size: 'sm', className: 'mt-md' })}
      >
        Открыть залы и расписание
      </Link>
    </section>
  );
}

/**
 * `/admin/$businessId/calendar` route: placeholder for the admin calendar of stage 6 (onboarding lands here).
 *
 * @remarks See {@link http://localhost:3002/docs/features/booking-rules | Booking rules}.
 */
export const Route = createFileRoute('/admin/$businessId/calendar')({
  component: CalendarStubPage,
});
