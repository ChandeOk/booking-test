import { createFileRoute, Outlet, redirect, useRouterState } from '@tanstack/react-router';
import { ShellLayout } from '../components/layouts/shell-layout';
import { ShellNavLink } from '../components/layouts/shell-nav';
import { sessionQueryOptions } from '../features/auth/session';
import { BusinessSwitcher } from '../features/businesses/business-switcher';
import { extractBusinessIdFromPathname } from '../features/businesses/public-url';

function AdminLayout() {
  const { authSession } = Route.useRouteContext();
  const pathname = useRouterState({ select: (routerState) => routerState.location.pathname });
  const currentBusinessId = extractBusinessIdFromPathname(pathname);

  return (
    <ShellLayout
      title="Панель администратора"
      subtitle="Админка бизнеса"
      phone={authSession.user.phone}
      headerActions={
        <BusinessSwitcher
          memberships={authSession.memberships}
          currentBusinessId={currentBusinessId}
        />
      }
      navItems={[
        <ShellNavLink key="businesses" to="/admin" activeOptions={{ exact: true }}>
          Мои бизнесы
        </ShellNavLink>,
        <ShellNavLink key="new-business" to="/onboarding">
          Новый бизнес
        </ShellNavLink>,
      ]}
    >
      <Outlet />
    </ShellLayout>
  );
}

/**
 * Layout route of the admin area (`/admin/**`): requires a session, otherwise redirects to `/login?redirect=...`.
 *
 * @remarks Contains the business switcher (when the user has several memberships) and top-level admin navigation. See {@link http://localhost:3002/docs/features/auth#frontend | Auth frontend} and {@link http://localhost:3002/docs/features/businesses-and-halls#frontend | Businesses and halls frontend}.
 */
export const Route = createFileRoute('/admin')({
  beforeLoad: async ({ context, location }) => {
    const authSession = await context.queryClient.ensureQueryData(sessionQueryOptions());
    if (authSession === null) {
      throw redirect({ to: '/login', search: { redirect: location.href } });
    }
    return { authSession };
  },
  component: AdminLayout,
});
