import { createFileRoute, Link } from '@tanstack/react-router';
import { Building2 } from 'lucide-react';
import { buttonClassName } from '../../components/ui';

function AdminOverviewPage() {
  const { authSession } = Route.useRouteContext();
  const memberships = authSession.memberships;

  return (
    <section className="rounded-card border border-border bg-card p-lg shadow-sm">
      <h2 className="text-lg font-semibold text-foreground">Ваши бизнесы</h2>
      {memberships.length === 0 ? (
        <div className="mt-md flex flex-col items-start gap-md">
          <p className="text-sm text-muted-foreground">
            У вас пока нет бизнеса. Создайте его в онбординге — форма появится в этапе 4.
          </p>
          <Link to="/onboarding" className={buttonClassName()}>
            Перейти в онбординг
          </Link>
        </div>
      ) : (
        <>
          <ul className="mt-md flex flex-col gap-sm">
            {memberships.map((membership) => (
              <li
                key={membership.businessId}
                className="flex items-center justify-between gap-md rounded-control border border-border bg-background px-md py-2.5"
              >
                <span className="flex items-center gap-sm text-sm font-medium text-foreground">
                  <Building2 aria-hidden="true" className="size-4 text-primary" />
                  {membership.businessName}
                </span>
                <span className="rounded-full bg-muted px-sm py-0.5 text-xs font-medium text-muted-foreground">
                  {membership.role === 'owner' ? 'Владелец' : 'Администратор'}
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-md text-sm text-muted-foreground">
            Выбор бизнеса, залы и календарь появятся в этапах 4–6.
          </p>
        </>
      )}
    </section>
  );
}

/**
 * `/admin` index route: greeting for the signed-in administrator and the list of their businesses.
 *
 * @remarks See {@link http://localhost:3002/docs/features/auth#frontend | Auth frontend}.
 */
export const Route = createFileRoute('/admin/')({
  component: AdminOverviewPage,
});
