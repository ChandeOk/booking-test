import { createFileRoute, Outlet, redirect } from '@tanstack/react-router';
import { ShellLayout } from '../components/layouts/shell-layout';
import { ShellNavStub } from '../components/layouts/shell-nav';
import { sessionQueryOptions } from '../features/auth/session';

function AccountLayout() {
  const { authSession } = Route.useRouteContext();

  return (
    <ShellLayout
      title="Личный кабинет"
      subtitle="Клиент"
      phone={authSession.user.phone}
      navItems={[
        <ShellNavStub key="bookings" label="Мои брони" isCurrent />,
        <ShellNavStub key="catalog" label="Каталог залов" hint="этап 7" />,
      ]}
    >
      <Outlet />
    </ShellLayout>
  );
}

/**
 * Layout route of the client account (`/account/**`): requires a session, otherwise redirects to `/login?redirect=...`.
 *
 * @remarks See {@link http://localhost:3002/docs/features/auth#frontend | Auth frontend}.
 */
export const Route = createFileRoute('/account')({
  beforeLoad: async ({ context, location }) => {
    const authSession = await context.queryClient.ensureQueryData(sessionQueryOptions());
    if (authSession === null) {
      throw redirect({ to: '/login', search: { redirect: location.href } });
    }
    return { authSession };
  },
  component: AccountLayout,
});
