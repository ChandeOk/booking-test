import { createFileRoute, Link, redirect } from '@tanstack/react-router';
import { buttonClassName } from '../components/ui';
import { sessionQueryOptions } from '../features/auth/session';
import { UserMenu } from '../features/auth/user-menu';

function OnboardingPage() {
  const { authSession } = Route.useRouteContext();

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-lg">
      <header className="rounded-card border border-border bg-card p-lg shadow-sm">
        <p className="text-xs font-semibold tracking-wide text-primary uppercase">Онбординг</p>
        <h1 className="mt-xs text-2xl font-bold text-foreground">Создание бизнеса</h1>
        <p className="mt-sm text-sm text-muted-foreground">
          Шаги «создание бизнеса → первый зал → расписание → базовый тариф» появятся в этапе 4. Вы
          уже вошли как {authSession.user.phone}.
        </p>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-md rounded-card border border-border bg-card p-lg shadow-sm">
        {authSession.memberships.length > 0 ? (
          <Link to="/admin" className={buttonClassName()}>
            Перейти в админку
          </Link>
        ) : (
          <p className="text-sm text-muted-foreground">
            Бизнесов пока нет — их создание в этапе 4.
          </p>
        )}
        <UserMenu phone={authSession.user.phone} />
      </div>
    </div>
  );
}

/**
 * `/onboarding` route: requires a session and points to the onboarding flow (full wizard arrives in stage 4).
 *
 * @remarks See {@link http://localhost:3002/docs/features/auth#frontend | Auth frontend}.
 */
export const Route = createFileRoute('/onboarding')({
  beforeLoad: async ({ context, location }) => {
    const authSession = await context.queryClient.ensureQueryData(sessionQueryOptions());
    if (authSession === null) {
      throw redirect({ to: '/login', search: { redirect: location.href } });
    }
    return { authSession };
  },
  component: OnboardingPage,
});
