import { createFileRoute, Link, Outlet, redirect } from '@tanstack/react-router';
import { BusinessHeaderLoadingSkeleton } from '../../components/layouts/loading-skeletons';
import { ShellNavLink, ShellNavStub } from '../../components/layouts/shell-nav';
import { buttonClassName } from '../../components/ui';
import { useBusiness } from '../../features/businesses/api';
import { getBusinessErrorMessage } from '../../features/businesses/business-error-messages';
import { CopyButton } from '../../features/businesses/copy-button';
import { buildPublicBookingUrl } from '../../features/businesses/public-url';

function BusinessLayout() {
  const { businessId } = Route.useParams();
  const { authSession } = Route.useRouteContext();
  const businessQuery = useBusiness(businessId);
  const membership = authSession.memberships.find(
    (candidateMembership) => candidateMembership.businessId === businessId,
  );

  if (businessQuery.isPending) {
    return <BusinessHeaderLoadingSkeleton />;
  }

  if (businessQuery.isError || businessQuery.data === undefined) {
    return (
      <section className="rounded-card border border-border bg-card p-lg shadow-sm">
        <h2 className="text-lg font-semibold text-foreground">Бизнес недоступен</h2>
        <p className="mt-sm text-sm text-muted-foreground">
          {getBusinessErrorMessage(businessQuery.error)}
        </p>
        <Link to="/admin" className={buttonClassName({ variant: 'secondary', size: 'sm' })}>
          К списку бизнесов
        </Link>
      </section>
    );
  }

  const business = businessQuery.data;
  const publicBookingUrl = buildPublicBookingUrl(business.slug);

  return (
    <div className="flex flex-col gap-lg">
      <section className="flex flex-wrap items-center justify-between gap-md rounded-card border border-border bg-card p-lg shadow-sm">
        <div>
          <p className="text-xs font-semibold tracking-wide text-primary uppercase">Бизнес</p>
          <h2 className="mt-xs text-xl font-bold text-foreground">{business.name}</h2>
          <p className="mt-xs text-sm text-muted-foreground">
            {membership?.role === 'owner' ? 'Владелец' : 'Администратор'} · таймзона{' '}
            {business.timezone}
          </p>
        </div>
        <div className="flex min-w-0 flex-wrap items-center gap-sm">
          <a
            href={publicBookingUrl}
            target="_blank"
            rel="noreferrer"
            className="max-w-full truncate rounded-control bg-primary/5 px-sm py-1.5 text-xs font-medium text-primary hover:underline"
          >
            {publicBookingUrl}
          </a>
          <CopyButton value={publicBookingUrl} />
        </div>
      </section>

      <nav aria-label="Разделы бизнеса" className="flex flex-wrap gap-sm">
        <ShellNavLink to="/admin/$businessId/calendar" params={{ businessId }}>
          Календарь
        </ShellNavLink>
        <ShellNavLink to="/admin/$businessId/halls" params={{ businessId }}>
          Залы и расписание
        </ShellNavLink>
        <ShellNavStub label="Тарифы" hint="в зале" />
        <ShellNavLink to="/admin/$businessId/promo-codes" params={{ businessId }}>
          Промокоды
        </ShellNavLink>
        <ShellNavLink to="/admin/$businessId/integrations" params={{ businessId }}>
          Интеграции
        </ShellNavLink>
        <ShellNavLink to="/admin/$businessId/settings" params={{ businessId }}>
          Настройки
        </ShellNavLink>
      </nav>

      <Outlet />
    </div>
  );
}

/**
 * Layout route of a business area (`/admin/$businessId/**`): checks that the user is a member and shows
 * the business header (name, role, public link) with business navigation.
 *
 * @remarks Non-members are redirected to `/admin`; API calls still enforce tenant scope server-side. See {@link http://localhost:3002/docs/features/businesses-and-halls#frontend | Businesses and halls frontend}.
 */
export const Route = createFileRoute('/admin/$businessId')({
  beforeLoad: ({ context, params }) => {
    const membership = context.authSession.memberships.find(
      (candidateMembership) => candidateMembership.businessId === params.businessId,
    );
    if (membership === undefined) {
      throw redirect({ to: '/admin' });
    }
  },
  component: BusinessLayout,
});
