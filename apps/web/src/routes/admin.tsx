import { createFileRoute, Outlet, redirect } from '@tanstack/react-router';
import { ShellLayout, type ShellNavItem } from '../components/layouts/shell-layout';
import { sessionQueryOptions } from '../features/auth/session';

const adminNavItems: readonly ShellNavItem[] = [
  { label: 'Обзор', isCurrent: true },
  { label: 'Залы и расписание', hint: 'этап 4' },
  { label: 'Тарифы', hint: 'этап 5' },
  { label: 'Календарь', hint: 'этап 6' },
  { label: 'Промокоды', hint: 'этап 8' },
  { label: 'Интеграции', hint: 'этап 9' },
];

function AdminLayout() {
  const { authSession } = Route.useRouteContext();

  return (
    <ShellLayout
      title="Панель администратора"
      subtitle="Админка бизнеса"
      phone={authSession.user.phone}
      navItems={adminNavItems}
    >
      <Outlet />
    </ShellLayout>
  );
}

/**
 * Layout route of the admin area (`/admin/**`): requires a session, otherwise redirects to `/login?redirect=...`.
 *
 * @remarks See {@link http://localhost:3002/docs/features/auth#frontend | Auth frontend}.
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
