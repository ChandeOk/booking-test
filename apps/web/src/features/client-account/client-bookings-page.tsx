import type { ClientBooking, MyBookingsFilter } from '@booking/contracts';
import { Link } from '@tanstack/react-router';
import { CalendarClock, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { CardListLoadingSkeleton } from '../../components/layouts/loading-skeletons';
import { Button, buttonClassName, EmptyState } from '../../components/ui';
import {
  formatLocalDateLong,
  formatLocalIntervalInTimeZone,
  formatLocalTimeInTimeZone,
  getLocalDateInTimeZone,
} from '../../lib/business-time';
import { formatKopecksAsRubles } from '../../lib/money';
import { getBookingErrorMessage } from '../bookings/booking-error-messages';
import {
  BOOKING_SOURCE_LABELS,
  BOOKING_STATUS_LABELS,
  formatDurationLabel,
  getBookingDurationMinutes,
} from '../bookings/booking-format';
import { ClientCancelBookingDialog } from './client-cancel-booking-dialog';
import { useMyBookings } from './queries';

const FILTER_OPTIONS: readonly { readonly value: MyBookingsFilter; readonly label: string }[] = [
  { value: 'upcoming', label: 'Предстоящие' },
  { value: 'past', label: 'Прошедшие' },
  { value: 'cancelled', label: 'Отменённые' },
];

function getEmptyStateTitle(bookingFilter: MyBookingsFilter): string {
  switch (bookingFilter) {
    case 'upcoming':
      return 'Предстоящих броней нет';
    case 'past':
      return 'Прошедших броней нет';
    case 'cancelled':
      return 'Отменённых броней нет';
  }
}

function getEmptyStateText(bookingFilter: MyBookingsFilter): string {
  switch (bookingFilter) {
    case 'upcoming':
      return 'Перейдите по публичной ссылке бизнеса и забронируйте свободное время.';
    case 'past':
      return 'После завершения брони появятся в этом разделе.';
    case 'cancelled':
      return 'Отменённые вами брони будут перечислены здесь.';
  }
}

function getStatusBadgeClassName(bookingStatus: ClientBooking['status']): string {
  switch (bookingStatus) {
    case 'confirmed':
      return 'rounded-full bg-primary/5 px-sm py-0.5 text-xs font-medium text-primary';
    case 'cancelled':
      return 'rounded-full bg-muted px-sm py-0.5 text-xs font-medium text-muted-foreground';
    case 'completed':
    case 'no_show':
      return 'rounded-full bg-muted px-sm py-0.5 text-xs font-medium text-muted-foreground';
  }
}

function canCancelClientBooking(clientBooking: ClientBooking): boolean {
  return (
    clientBooking.status === 'confirmed' && new Date(clientBooking.startsAt).getTime() > Date.now()
  );
}

/**
 * Client account bookings page: own bookings across all businesses with «upcoming / past / cancelled»
 * filters, business timezone formatting and cancellation with confirmation.
 *
 * @returns Bookings list page for `/account/bookings`.
 * @remarks Data comes from `GET /api/me/bookings?filter=...`; cancellation calls
 * `POST /api/me/bookings/:bookingId/cancel` (`useCancelMyBooking`) and invalidates the list and public
 * availability. Times are rendered in each booking's business timezone. See
 * {@link http://localhost:3002/docs/features/client-account#frontend | Client account frontend}.
 */
export function ClientBookingsPage() {
  const [activeFilter, setActiveFilter] = useState<MyBookingsFilter>('upcoming');
  const [cancelBooking, setCancelBooking] = useState<ClientBooking | null>(null);
  const myBookingsQuery = useMyBookings(activeFilter);
  const bookings = myBookingsQuery.data ?? [];

  return (
    <section className="flex flex-col gap-md rounded-card border border-border bg-card p-lg shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-md">
        <div>
          <h2 className="text-lg font-semibold text-foreground">Мои брони</h2>
          <p className="mt-xs text-sm text-muted-foreground">
            Брони во всех компаниях: предстоящие, прошедшие и отменённые. Время указано в таймзоне
            каждого бизнеса.
          </p>
        </div>
        <Button
          variant="secondary"
          size="sm"
          disabled={myBookingsQuery.isFetching}
          onClick={() => {
            void myBookingsQuery.refetch();
          }}
        >
          <RefreshCw
            aria-hidden="true"
            className={myBookingsQuery.isFetching ? 'size-4 animate-spin' : 'size-4'}
          />
          Обновить
        </Button>
      </div>

      <fieldset className="flex flex-wrap items-center gap-xs rounded-control bg-muted p-xs">
        <legend className="sr-only">Фильтр броней</legend>
        {FILTER_OPTIONS.map((filterOption) => (
          <Button
            key={filterOption.value}
            type="button"
            size="sm"
            variant={activeFilter === filterOption.value ? 'primary' : 'ghost'}
            aria-pressed={activeFilter === filterOption.value}
            onClick={() => setActiveFilter(filterOption.value)}
          >
            {filterOption.label}
          </Button>
        ))}
      </fieldset>

      {myBookingsQuery.isPending ? <CardListLoadingSkeleton label="Загружаем ваши брони…" /> : null}

      {myBookingsQuery.isError ? (
        <div className="rounded-control border border-destructive/30 bg-card px-md py-sm text-sm text-destructive">
          <p role="alert">{getBookingErrorMessage(myBookingsQuery.error)}</p>
          <Button
            variant="secondary"
            size="sm"
            className="mt-sm"
            onClick={() => {
              void myBookingsQuery.refetch();
            }}
          >
            Повторить
          </Button>
        </div>
      ) : null}

      {myBookingsQuery.isSuccess && bookings.length === 0 ? (
        <EmptyState
          icon={CalendarClock}
          title={getEmptyStateTitle(activeFilter)}
          description={getEmptyStateText(activeFilter)}
          action={
            activeFilter === 'upcoming' ? (
              <Link to="/" className={buttonClassName({ variant: 'secondary', size: 'sm' })}>
                На главную
              </Link>
            ) : undefined
          }
        />
      ) : null}

      {bookings.length > 0 ? (
        <ul className="flex flex-col gap-sm">
          {bookings.map((clientBooking) => {
            const localDate = getLocalDateInTimeZone(
              clientBooking.startsAt,
              clientBooking.timezone,
            );
            const isCancellable = canCancelClientBooking(clientBooking);
            return (
              <li
                key={clientBooking.id}
                className="flex flex-col gap-md rounded-card border border-border bg-background p-md"
              >
                <div className="flex flex-wrap items-start justify-between gap-sm">
                  <div className="min-w-0">
                    <h3 className="text-base font-semibold text-foreground">
                      {clientBooking.businessName}
                    </h3>
                    <p className="mt-xs flex flex-wrap items-center gap-xs text-sm text-muted-foreground">
                      <CalendarClock aria-hidden="true" className="size-4" />
                      {clientBooking.hallName} ·{' '}
                      {formatLocalDateLong(localDate, clientBooking.timezone)}
                    </p>
                  </div>
                  <span className={getStatusBadgeClassName(clientBooking.status)}>
                    {BOOKING_STATUS_LABELS[clientBooking.status]}
                  </span>
                </div>

                <dl className="grid gap-xs text-sm sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <dt className="text-xs text-muted-foreground">Время</dt>
                    <dd className="font-medium text-foreground">
                      {formatLocalTimeInTimeZone(clientBooking.startsAt, clientBooking.timezone)}–
                      {formatLocalTimeInTimeZone(clientBooking.endsAt, clientBooking.timezone)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Длительность</dt>
                    <dd className="font-medium text-foreground">
                      {formatDurationLabel(getBookingDurationMinutes(clientBooking))}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Стоимость</dt>
                    <dd className="font-semibold text-foreground">
                      {formatKopecksAsRubles(clientBooking.totalAmount)}
                      {clientBooking.discountAmount > 0 ? (
                        <span className="block text-xs font-normal text-muted-foreground">
                          База {formatKopecksAsRubles(clientBooking.baseAmount)} · скидка −
                          {formatKopecksAsRubles(clientBooking.discountAmount)}
                        </span>
                      ) : null}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Источник</dt>
                    <dd className="font-medium text-foreground">
                      {BOOKING_SOURCE_LABELS[clientBooking.source]}
                    </dd>
                  </div>
                </dl>

                <div className="flex flex-wrap items-center justify-between gap-sm">
                  <span className="text-xs text-muted-foreground">
                    {formatLocalIntervalInTimeZone(
                      clientBooking.startsAt,
                      clientBooking.endsAt,
                      clientBooking.timezone,
                    )}{' '}
                    · {clientBooking.timezone}
                  </span>
                  <div className="flex flex-wrap items-center gap-sm">
                    <Link
                      to="/book/$slug"
                      params={{ slug: clientBooking.businessSlug }}
                      className={buttonClassName({ variant: 'secondary', size: 'sm' })}
                    >
                      Забронировать ещё
                    </Link>
                    {isCancellable ? (
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        onClick={() => setCancelBooking(clientBooking)}
                      >
                        Отменить
                      </Button>
                    ) : null}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      ) : null}

      {cancelBooking !== null ? (
        <ClientCancelBookingDialog
          open
          booking={cancelBooking}
          onOpenChange={(isOpen) => {
            if (!isOpen) {
              setCancelBooking(null);
            }
          }}
        />
      ) : null}
    </section>
  );
}
