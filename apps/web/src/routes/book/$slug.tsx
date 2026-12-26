import { createFileRoute, Link, notFound } from '@tanstack/react-router';
import { buttonClassName } from '../../components/ui';
import { PublicBookingPage } from '../../features/public-booking/public-booking-page';
import { publicBusinessQueryOptions } from '../../features/public-booking/queries';
import { ApiRequestError } from '../../lib/api-client';

function PublicBookingRoutePage() {
  const { slug } = Route.useParams();
  return <PublicBookingPage slug={slug} />;
}

function BookingNotFoundPage() {
  return (
    <section className="mx-auto flex w-full max-w-xl flex-col items-center gap-md rounded-card border border-border bg-card p-xl text-center shadow-sm">
      <p className="text-sm font-semibold text-primary">404</p>
      <h1 className="text-2xl font-bold text-foreground">Страница бронирования не найдена</h1>
      <p className="text-base text-muted-foreground">
        Проверьте ссылку вида <code>/book/&lt;адрес&gt;</code> или запросите актуальную ссылку у
        администратора бизнеса.
      </p>
      <Link to="/" className={buttonClassName()}>
        На главную
      </Link>
    </section>
  );
}

/**
 * `/book/$slug` route: public booking page with a 404 not-found component for unknown slugs.
 *
 * @remarks `beforeLoad` prefetches the public business profile and throws `notFound()` on
 * `404 BUSINESS_NOT_FOUND`; network errors fall through so the page can show a retry state. See
 * {@link http://localhost:3002/docs/features/public-booking#frontend | Public booking frontend}.
 */
export const Route = createFileRoute('/book/$slug')({
  beforeLoad: async ({ params, context }) => {
    try {
      await context.queryClient.ensureQueryData(publicBusinessQueryOptions(params.slug));
    } catch (error) {
      if (error instanceof ApiRequestError && error.code === 'BUSINESS_NOT_FOUND') {
        throw notFound();
      }
    }
  },
  component: PublicBookingRoutePage,
  notFoundComponent: BookingNotFoundPage,
});
