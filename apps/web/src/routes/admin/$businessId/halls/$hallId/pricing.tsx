import { createFileRoute, Link } from '@tanstack/react-router';
import { buttonClassName } from '../../../../../components/ui';

function HallPricingStubPage() {
  const { businessId, hallId } = Route.useParams();

  return (
    <section className="rounded-card border border-border bg-card p-lg shadow-sm">
      <p className="text-xs font-semibold tracking-wide text-primary uppercase">Тарифы зала</p>
      <h2 className="mt-xs text-lg font-semibold text-foreground">
        Тарифная сетка и расчёт стоимости
      </h2>
      <p className="mt-sm text-sm text-muted-foreground">
        Правила по дням недели, времени суток и длительности, а также расчёт стоимости бронирования
        появятся в этапе 5. Сейчас у зала уже есть базовый тариф, заданный при создании.
      </p>
      <div className="mt-md flex flex-wrap gap-sm">
        <Link
          to="/admin/$businessId/halls/$hallId/schedule"
          params={{ businessId, hallId }}
          className={buttonClassName({ variant: 'secondary', size: 'sm' })}
        >
          Расписание зала
        </Link>
        <Link
          to="/admin/$businessId/halls"
          params={{ businessId }}
          className={buttonClassName({ variant: 'ghost', size: 'sm' })}
        >
          К списку залов
        </Link>
      </div>
    </section>
  );
}

/**
 * `/admin/$businessId/halls/$hallId/pricing` route: placeholder for the pricing section of stage 5.
 *
 * @remarks See {@link http://localhost:3002/docs/features/pricing | Pricing}.
 */
export const Route = createFileRoute('/admin/$businessId/halls/$hallId/pricing')({
  component: HallPricingStubPage,
});
