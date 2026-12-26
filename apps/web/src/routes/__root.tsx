import { ReactQueryDevtools } from '@tanstack/react-query-devtools';
import { createRootRouteWithContext, Link, Outlet } from '@tanstack/react-router';
import { TanStackRouterDevtools } from '@tanstack/react-router-devtools';
import { ToastRegion } from '../components/ui';
import type { RouterContext } from '../lib/router-context';

const navigationLinks = [
  { to: '/', label: 'Главная' },
  { to: '/ui-kit', label: 'UI-кит' },
  { to: '/login', label: 'Вход' },
] as const;

const docsUrl = 'http://localhost:3002/docs';

function RootLayout() {
  const isDevelopment = import.meta.env.DEV;

  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-md px-lg py-md">
          <Link to="/" className="text-lg font-bold text-foreground">
            Hall Booking
          </Link>
          <nav aria-label="Основная навигация" className="flex items-center gap-sm">
            {navigationLinks.map((navigationLink) => (
              <Link
                key={navigationLink.to}
                to={navigationLink.to}
                className="rounded-control px-md py-1.5 text-sm font-medium text-muted-foreground transition-colors duration-200 hover:bg-muted hover:text-foreground"
                activeProps={{ className: 'bg-muted text-foreground' }}
                activeOptions={{ exact: true }}
              >
                {navigationLink.label}
              </Link>
            ))}
            <a
              href={docsUrl}
              target="_blank"
              rel="noreferrer"
              className="rounded-control px-md py-1.5 text-sm font-medium text-primary transition-colors duration-200 hover:bg-muted"
            >
              Документация
            </a>
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-lg py-xl md:py-2xl">
        <Outlet />
      </main>

      <footer className="border-t border-border bg-card">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-sm px-lg py-md text-sm text-muted-foreground">
          <span>Hall Booking — прототип платформы бронирования залов</span>
          <span>Этап 9 из 11 · онлайн-бронирование, промокоды и интеграции</span>
        </div>
      </footer>

      <ToastRegion />
      {isDevelopment ? <TanStackRouterDevtools position="bottom-left" /> : null}
      {isDevelopment ? (
        <ReactQueryDevtools initialIsOpen={false} buttonPosition="bottom-right" />
      ) : null}
    </div>
  );
}

function NotFoundPage() {
  return (
    <section className="mx-auto max-w-xl rounded-card border border-border bg-card p-xl text-center shadow-sm">
      <p className="text-sm font-semibold text-primary">404</p>
      <h1 className="mt-sm text-2xl font-bold text-foreground">Страница не найдена</h1>
      <p className="mt-sm text-base text-muted-foreground">
        Проверьте адрес или вернитесь на главную страницу.
      </p>
      <Link
        to="/"
        className="mt-lg inline-flex rounded-control bg-primary px-lg py-2.5 text-sm font-semibold text-on-primary transition-colors duration-200 hover:bg-primary/90"
      >
        На главную
      </Link>
    </section>
  );
}

/**
 * Root route of the SPA: shared header, footer, toast region and devtools.
 *
 * @remarks See {@link http://localhost:3002/docs/contributing#frontend-conventions | Frontend conventions}.
 */
export const Route = createRootRouteWithContext<RouterContext>()({
  component: RootLayout,
  notFoundComponent: NotFoundPage,
});
