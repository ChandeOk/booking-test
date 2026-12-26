import { createFileRoute, Link } from '@tanstack/react-router';
import { Building2, Plus, Settings } from 'lucide-react';
import { buttonClassName, EmptyState } from '../../components/ui';

function AdminOverviewPage() {
  const { authSession } = Route.useRouteContext();
  const memberships = authSession.memberships;

  return (
    <section className="rounded-card border border-border bg-card p-lg shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-md">
        <div>
          <h2 className="text-lg font-semibold text-foreground">Ваши бизнесы</h2>
          <p className="mt-xs text-sm text-muted-foreground">
            Выберите бизнес, чтобы управлять залами, расписанием и настройками.
          </p>
        </div>
        <Link to="/onboarding" className={buttonClassName()}>
          <Plus aria-hidden="true" className="size-4" />
          Добавить бизнес
        </Link>
      </div>

      {memberships.length === 0 ? (
        <EmptyState
          className="mt-md"
          icon={Building2}
          title="Бизнесов пока нет"
          description="Создайте первый бизнес в онбординге: название и короткий адрес ссылки, первый зал, расписание и базовый тариф."
          action={
            <Link to="/onboarding" className={buttonClassName()}>
              Перейти в онбординг
            </Link>
          }
        />
      ) : (
        <ul className="mt-md flex flex-col gap-sm">
          {memberships.map((membership) => (
            <li
              key={membership.businessId}
              className="flex flex-wrap items-center justify-between gap-md rounded-control border border-border bg-background px-md py-3"
            >
              <div className="flex items-center gap-sm">
                <Building2 aria-hidden="true" className="size-4 text-primary" />
                <div>
                  <p className="text-sm font-medium text-foreground">{membership.businessName}</p>
                  <span className="text-xs text-muted-foreground">
                    {membership.role === 'owner' ? 'Владелец' : 'Администратор'}
                  </span>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-sm">
                <Link
                  to="/admin/$businessId/settings"
                  params={{ businessId: membership.businessId }}
                  className={buttonClassName({ variant: 'ghost', size: 'sm' })}
                >
                  <Settings aria-hidden="true" className="size-4" />
                  Настройки
                </Link>
                <Link
                  to="/admin/$businessId/halls"
                  params={{ businessId: membership.businessId }}
                  className={buttonClassName({ size: 'sm' })}
                >
                  Открыть залы
                </Link>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/**
 * `/admin` index route: list of businesses available to the signed-in administrator with quick links.
 *
 * @remarks See {@link http://localhost:3002/docs/features/businesses-and-halls#frontend | Businesses and halls frontend}.
 */
export const Route = createFileRoute('/admin/')({
  component: AdminOverviewPage,
});
