import { createFileRoute, Outlet, redirect } from '@tanstack/react-router';
import { ShellLayout, type ShellNavItem } from '../components/layouts/shell-layout';
import { sessionQueryOptions } from '../features/auth/session';

const accountNavItems: readonly ShellNavItem[] = [
  { label: 'Мои брони', isCurrent: true },
  { label: 'Каталог залов', hint: 'этап 7' },
];

function AccountLayout() {
  const { authSession } = Route.useRouteContext();

  return (
    <ShellLayout
      title="Личный кабинет"
      subtitle="Клиент"
      phone={authSession.user.phone}
      navItems={accountNavItems}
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
