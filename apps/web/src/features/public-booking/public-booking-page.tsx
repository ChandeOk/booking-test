import type { Booking, FreeInterval, PublicHallDetails } from '@booking/contracts';
import { Link } from '@tanstack/react-router';
import { Building2, CalendarDays, CalendarX, CheckCircle2, Clock, Users } from 'lucide-react';
import { type ReactNode, useEffect, useState } from 'react';
import { PublicBookingLoadingSkeleton } from '../../components/layouts/loading-skeletons';
import {
  Button,
  buttonClassName,
  EmptyState,
  Field,
  FieldDescription,
  FieldLabel,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Skeleton,
} from '../../components/ui';
import {
  addLocalDays,
  formatCalendarDayTitle,
  formatLocalDateLong,
  formatLocalIntervalInTimeZone,
  getLocalDateInTimeZone,
  getLocalDayRangeUtc,
  getLocalMinuteOfDay,
  getTodayDateInTimeZone,
  isValidLocalDate,
} from '../../lib/business-time';
import { formatKopecksAsRubles } from '../../lib/money';
import { useSession } from '../auth/session';
import { getBookingErrorMessage } from '../bookings/booking-error-messages';
import { BOOKING_STATUS_LABELS, formatDurationLabel } from '../bookings/booking-format';
import { getPricingErrorMessage } from '../pricing/pricing-error-messages';
import { PromoCodeField } from '../promo-codes/promo-code-field';
import {
  getPromoCodeRejectionMessage,
  isPromoCodeError,
} from '../promo-codes/promo-error-messages';
import { useAppliedPromoCode } from '../promo-codes/use-applied-promo-code';
import { PublicBookingCheckoutDialog } from './public-booking-checkout-dialog';
import { usePublicAvailability, usePublicBusiness, usePublicQuote } from './queries';

const SLOT_STEP_MINUTES = 30;
const MAX_PUBLIC_DURATION_MINUTES = 24 * 60;
const QUICK_DATE_COUNT = 14;

interface PublicStartOption {
  readonly startsAt: string;
  readonly localMinute: number;
  readonly freeIntervalEndMs: number;
}

interface ConfirmedPublicBooking {
  readonly booking: Booking;
  readonly hallName: string;
}

/**
 * Props of {@link PublicBookingPage}.
 *
 * @remarks See {@link http://localhost:3002/docs/features/public-booking | Public booking}.
 */
export interface PublicBookingPageProps {
  readonly slug: string;
}

function buildStartOptions(
  freeIntervals: readonly FreeInterval[],
  businessTimeZone: string,
): PublicStartOption[] {
  const startOptions: PublicStartOption[] = [];
  for (const freeInterval of freeIntervals) {
    const intervalStartMs = new Date(freeInterval.from).getTime();
    const intervalEndMs = new Date(freeInterval.to).getTime();
    let cursorMs = intervalStartMs;
    while (cursorMs + SLOT_STEP_MINUTES * 60_000 <= intervalEndMs) {
      const startsAt = new Date(cursorMs).toISOString();
      startOptions.push({
        startsAt,
        localMinute: getLocalMinuteOfDay(startsAt, businessTimeZone),
        freeIntervalEndMs: intervalEndMs,
      });
      cursorMs += SLOT_STEP_MINUTES * 60_000;
    }
  }
  return startOptions.sort(
    (leftOption, rightOption) => leftOption.localMinute - rightOption.localMinute,
  );
}

function formatHallWorkingHours(hall: PublicHallDetails): string {
  const workingDays = hall.schedule.days.filter((scheduleDay) => scheduleDay.isWorking);
  if (workingDays.length === 0) {
    return 'Временно не работает';
  }
  const firstWorkingDay = workingDays[0];
  if (firstWorkingDay === undefined) {
    return 'Временно не работает';
  }
  const areHoursIdentical = workingDays.every(
    (scheduleDay) =>
      scheduleDay.opensAtMinute === firstWorkingDay.opensAtMinute &&
      scheduleDay.closesAtMinute === firstWorkingDay.closesAtMinute,
  );
  if (!areHoursIdentical) {
    return 'Разные часы по дням — слоты ниже учитывают расписание';
  }
  const daysLabel = workingDays.length === 7 ? 'Ежедневно' : `${workingDays.length} дн. в неделю`;
  const localMinuteLabel = (minuteOfDay: number) =>
    `${String(Math.floor(minuteOfDay / 60)).padStart(2, '0')}:${String(minuteOfDay % 60).padStart(2, '0')}`;
  return `${daysLabel}, ${localMinuteLabel(firstWorkingDay.opensAtMinute)}–${localMinuteLabel(firstWorkingDay.closesAtMinute)}`;
}

/**
 * Public booking page for one business slug: hall selection, quick date picker, free 30-minute start slots,
 * duration selection, automatic public quote, checkout dialog with inline OTP and a success screen.
 *
 * @param props - Public business slug from the route.
 * @returns Mobile-first public booking page.
 * @remarks Free slots come from `GET /api/public/businesses/:slug/availability`, prices from
 * `POST /api/public/businesses/:slug/pricing/quote` (with the applied `promoCode` when present), and booking creation
 * from `POST /api/public/businesses/:slug/bookings` (requires a session obtained inline via OTP `0000`). An
 * inapplicable promo code is dropped with an explanatory message and the base quote is shown again. Unknown slugs are
 * handled by the route `notFoundComponent`. See
 * {@link http://localhost:3002/docs/features/public-booking#frontend | Public booking frontend} and
 * {@link http://localhost:3002/docs/features/promo-codes#frontend | Promo codes frontend}.
 */
export function PublicBookingPage({ slug }: PublicBookingPageProps) {
  const publicBusinessQuery = usePublicBusiness(slug);
  const sessionQuery = useSession();
  const authSession = sessionQuery.data ?? null;

  const [selectedHallId, setSelectedHallId] = useState('');
  const [selectedDate, setSelectedDate] = useState('');
  const [selectedStartIso, setSelectedStartIso] = useState<string | null>(null);
  const [selectedDurationOption, setSelectedDurationOption] = useState('60');
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [confirmedBooking, setConfirmedBooking] = useState<ConfirmedPublicBooking | null>(null);
  const {
    promoCodeInput,
    setPromoCodeInput,
    appliedPromoCode,
    promoError,
    applyPromoCode,
    clearPromoCode,
    resetPromoCode,
    rejectPromoCode,
  } = useAppliedPromoCode();

  const business = publicBusinessQuery.data;
  const businessTimeZone = business?.timezone ?? 'Europe/Moscow';

  useEffect(() => {
    if (business === undefined) {
      return;
    }
    if (selectedHallId === '' && business.halls.length > 0) {
      setSelectedHallId(business.halls[0]?.id ?? '');
    }
    if (selectedDate === '') {
      setSelectedDate(getTodayDateInTimeZone(business.timezone));
    }
  }, [business, selectedHallId, selectedDate]);

  const selectedHall = business?.halls.find((hall) => hall.id === selectedHallId) ?? null;
  const availabilityRange =
    selectedDate === '' || !isValidLocalDate(selectedDate, businessTimeZone)
      ? null
      : getLocalDayRangeUtc(selectedDate, businessTimeZone);
  const availabilityQuery = usePublicAvailability(slug, selectedHallId, availabilityRange);
  const freeIntervals =
    availabilityQuery.data?.halls.find(
      (hallAvailability) => hallAvailability.hallId === selectedHallId,
    )?.intervals ?? [];
  const startOptions = buildStartOptions(freeIntervals, businessTimeZone);
  const selectedStart =
    startOptions.find((startOption) => startOption.startsAt === selectedStartIso) ?? null;

  const maxDurationMinutes =
    selectedStart === null
      ? 0
      : Math.min(
          MAX_PUBLIC_DURATION_MINUTES,
          Math.floor(
            (selectedStart.freeIntervalEndMs - new Date(selectedStart.startsAt).getTime()) / 60_000,
          ),
        );
  const durationOptions: { readonly value: string; readonly label: string }[] = [];
  for (let durationMinutes = 30; durationMinutes <= maxDurationMinutes; durationMinutes += 30) {
    durationOptions.push({
      value: String(durationMinutes),
      label: formatDurationLabel(durationMinutes),
    });
  }
  const activeDurationOption = durationOptions.some(
    (durationItem) => durationItem.value === selectedDurationOption,
  )
    ? selectedDurationOption
    : (durationOptions[0]?.value ?? '');
  const quoteInterval =
    selectedStart === null || activeDurationOption === ''
      ? null
      : {
          startsAt: selectedStart.startsAt,
          endsAt: new Date(
            new Date(selectedStart.startsAt).getTime() + Number(activeDurationOption) * 60_000,
          ).toISOString(),
        };
  const quoteQuery = usePublicQuote(
    slug,
    selectedHallId,
    quoteInterval,
    appliedPromoCode ?? undefined,
  );

  useEffect(() => {
    if (appliedPromoCode === null || !quoteQuery.isError || !isPromoCodeError(quoteQuery.error)) {
      return;
    }
    rejectPromoCode(
      getPromoCodeRejectionMessage(quoteQuery.error) ?? 'Промокод не применён к этой брони.',
    );
  }, [appliedPromoCode, quoteQuery.isError, quoteQuery.error, rejectPromoCode]);

  const todayLocalDate = getTodayDateInTimeZone(businessTimeZone);
  const quickDates = Array.from({ length: QUICK_DATE_COUNT }, (_, dayOffset) =>
    addLocalDays(todayLocalDate, dayOffset, businessTimeZone),
  ).filter((date): date is string => date !== null && date !== '');

  function selectHall(hallId: string): void {
    setSelectedHallId(hallId);
    setSelectedStartIso(null);
    setIsCheckoutOpen(false);
  }

  function selectDate(localDate: string): void {
    setSelectedDate(localDate);
    setSelectedStartIso(null);
    setIsCheckoutOpen(false);
  }

  let quoteSummaryContent: ReactNode = null;
  if (quoteQuery.isFetching) {
    quoteSummaryContent = (
      <div role="status" aria-busy="true" className="mt-xs flex flex-col gap-xs">
        <span className="sr-only">Считаем стоимость…</span>
        <Skeleton className="h-7 w-32" />
        <Skeleton className="h-4 w-44" />
      </div>
    );
  } else if (quoteQuery.isError) {
    quoteSummaryContent = (
      <p role="alert" className="mt-xs text-destructive">
        {getPricingErrorMessage(quoteQuery.error)}
      </p>
    );
  } else if (quoteQuery.data !== undefined && quoteInterval !== null) {
    const quoteData = quoteQuery.data;
    let promoDiscountContent: ReactNode = null;
    if (quoteData.discountAmount > 0) {
      let discountCaption = 'Скидка';
      if (appliedPromoCode !== null) {
        discountCaption = `Скидка по промокоду ${appliedPromoCode}`;
      }
      promoDiscountContent = (
        <div className="mt-xs flex flex-col gap-xs text-xs">
          <p className="flex items-center justify-between gap-md text-muted-foreground">
            <span>База</span>
            <span>{formatKopecksAsRubles(quoteData.baseAmount)}</span>
          </p>
          <p className="flex items-center justify-between gap-md font-medium text-primary">
            <span>{discountCaption}</span>
            <span>−{formatKopecksAsRubles(quoteData.discountAmount)}</span>
          </p>
        </div>
      );
    } else if (appliedPromoCode !== null) {
      promoDiscountContent = (
        <p className="mt-xs text-xs text-muted-foreground">Промокод {appliedPromoCode} применён.</p>
      );
    }
    quoteSummaryContent = (
      <>
        <p className="mt-xs text-2xl font-bold text-foreground">
          {formatKopecksAsRubles(quoteData.totalAmount)}
        </p>
        <p className="mt-xs text-xs text-muted-foreground">
          {formatLocalIntervalInTimeZone(
            quoteInterval.startsAt,
            quoteInterval.endsAt,
            businessTimeZone,
          )}{' '}
          · {formatDurationLabel(quoteData.totalMinutes)}
        </p>
        {promoDiscountContent}
      </>
    );
  } else {
    quoteSummaryContent = (
      <p className="mt-xs text-muted-foreground">Выберите время и длительность.</p>
    );
  }

  if (publicBusinessQuery.isPending) {
    return <PublicBookingLoadingSkeleton />;
  }

  if (publicBusinessQuery.isError || business === undefined) {
    return (
      <section className="mx-auto flex w-full max-w-xl flex-col gap-md rounded-card border border-border bg-card p-lg text-center shadow-sm">
        <h1 className="text-xl font-bold text-foreground">Не удалось открыть страницу</h1>
        <p role="alert" className="text-sm text-destructive">
          {getBookingErrorMessage(publicBusinessQuery.error)}
        </p>
        <div className="flex justify-center gap-sm">
          <Button
            variant="secondary"
            onClick={() => {
              void publicBusinessQuery.refetch();
            }}
          >
            Повторить
          </Button>
          <Link to="/" className={buttonClassName({ variant: 'ghost' })}>
            На главную
          </Link>
        </div>
      </section>
    );
  }

  const headerActions =
    authSession === null ? (
      <Link
        to="/login"
        search={{ redirect: `/book/${slug}` }}
        className={buttonClassName({ variant: 'secondary', size: 'sm' })}
      >
        Войти
      </Link>
    ) : (
      <Link
        to="/account/bookings"
        className={buttonClassName({ variant: 'secondary', size: 'sm' })}
      >
        Мои брони
      </Link>
    );

  let bookingContent: ReactNode;
  if (confirmedBooking !== null) {
    const confirmedLocalDate = getLocalDateInTimeZone(
      confirmedBooking.booking.startsAt,
      businessTimeZone,
    );
    const confirmedDateLabel = formatLocalDateLong(confirmedLocalDate, businessTimeZone);
    bookingContent = (
      <section className="flex flex-col items-start gap-md rounded-card border border-primary/40 bg-card p-lg shadow-sm">
        <span className="flex size-10 items-center justify-center rounded-full bg-primary/5 text-primary">
          <CheckCircle2 aria-hidden="true" className="size-6" />
        </span>
        <div>
          <h2 className="text-xl font-bold text-foreground">Бронь подтверждена!</h2>
          <p className="mt-xs text-sm text-muted-foreground">
            Мы сохранили бронь в вашем личном кабинете. Администратор зала видит её в календаре.
          </p>
        </div>
        <dl className="grid w-full gap-sm sm:grid-cols-2">
          <div className="rounded-control border border-border bg-background px-md py-2">
            <dt className="text-xs text-muted-foreground">Бизнес</dt>
            <dd className="text-sm font-semibold text-foreground">{business.name}</dd>
          </div>
          <div className="rounded-control border border-border bg-background px-md py-2">
            <dt className="text-xs text-muted-foreground">Зал</dt>
            <dd className="text-sm font-semibold text-foreground">{confirmedBooking.hallName}</dd>
          </div>
          <div className="rounded-control border border-border bg-background px-md py-2">
            <dt className="text-xs text-muted-foreground">Дата и время</dt>
            <dd className="text-sm font-semibold text-foreground">
              {confirmedDateLabel},{' '}
              {formatLocalIntervalInTimeZone(
                confirmedBooking.booking.startsAt,
                confirmedBooking.booking.endsAt,
                businessTimeZone,
              )}
            </dd>
          </div>
          <div className="rounded-control border border-border bg-background px-md py-2">
            <dt className="text-xs text-muted-foreground">Стоимость</dt>
            <dd className="text-sm font-semibold text-foreground">
              {formatKopecksAsRubles(confirmedBooking.booking.totalAmount)} ·{' '}
              {formatDurationLabel(
                Math.round(
                  (new Date(confirmedBooking.booking.endsAt).getTime() -
                    new Date(confirmedBooking.booking.startsAt).getTime()) /
                    60_000,
                ),
              )}
              {confirmedBooking.booking.discountAmount > 0 ? (
                <span className="mt-xs block text-xs font-normal text-muted-foreground">
                  База {formatKopecksAsRubles(confirmedBooking.booking.baseAmount)} · скидка −
                  {formatKopecksAsRubles(confirmedBooking.booking.discountAmount)}
                </span>
              ) : null}
            </dd>
          </div>
          <div className="rounded-control border border-border bg-background px-md py-2">
            <dt className="text-xs text-muted-foreground">Клиент</dt>
            <dd className="text-sm font-semibold text-foreground">
              {confirmedBooking.booking.clientName} · {confirmedBooking.booking.clientPhone}
            </dd>
          </div>
          <div className="rounded-control border border-border bg-background px-md py-2">
            <dt className="text-xs text-muted-foreground">Статус</dt>
            <dd className="text-sm font-semibold text-foreground">
              {BOOKING_STATUS_LABELS[confirmedBooking.booking.status]}
            </dd>
          </div>
        </dl>
        <div className="flex flex-wrap gap-sm">
          <Link to="/account/bookings" className={buttonClassName()}>
            Перейти в личный кабинет
          </Link>
          <Button
            variant="secondary"
            onClick={() => {
              setConfirmedBooking(null);
              setSelectedStartIso(null);
              setIsCheckoutOpen(false);
              resetPromoCode();
            }}
          >
            Забронировать ещё
          </Button>
        </div>
      </section>
    );
  } else {
    let slotsContent: ReactNode;
    if (availabilityQuery.isPending) {
      slotsContent = (
        <div role="status" aria-busy="true" className="flex flex-col gap-sm">
          <span className="sr-only">Загружаем свободное время…</span>
          <Skeleton className="h-4 w-48" />
          <div className="flex flex-wrap gap-sm">
            <Skeleton className="h-11 w-20" />
            <Skeleton className="h-11 w-20" />
            <Skeleton className="h-11 w-20" />
            <Skeleton className="h-11 w-20" />
          </div>
        </div>
      );
    } else if (availabilityQuery.isError) {
      slotsContent = (
        <div
          role="alert"
          className="rounded-control border border-destructive/30 bg-card px-md py-sm text-sm text-destructive"
        >
          <p>{getBookingErrorMessage(availabilityQuery.error)}</p>
          <Button
            variant="secondary"
            size="sm"
            className="mt-sm"
            onClick={() => {
              void availabilityQuery.refetch();
            }}
          >
            Повторить
          </Button>
        </div>
      );
    } else if (startOptions.length === 0) {
      slotsContent = (
        <EmptyState
          className="bg-background p-md shadow-none"
          icon={CalendarX}
          title="Свободного времени нет"
          description="На выбранную дату всё занято или зал не работает. Выберите другой день или другой зал."
        />
      );
    } else {
      slotsContent = (
        <div className="flex flex-col gap-md">
          <fieldset className="flex flex-wrap gap-sm">
            <legend className="sr-only">Свободное время начала</legend>
            {startOptions.map((startOption) => {
              const isSelected = startOption.startsAt === selectedStartIso;
              const localMinute = startOption.localMinute;
              const slotLabel = `${String(Math.floor(localMinute / 60)).padStart(2, '0')}:${String(localMinute % 60).padStart(2, '0')}`;
              return (
                <button
                  key={startOption.startsAt}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => {
                    setSelectedStartIso(startOption.startsAt);
                    setIsCheckoutOpen(false);
                  }}
                  className={
                    isSelected
                      ? 'min-h-11 rounded-control border border-primary bg-primary px-md py-2 text-sm font-semibold text-on-primary shadow-sm transition-colors duration-150'
                      : 'min-h-11 rounded-control border border-border bg-card px-md py-2 text-sm font-medium text-foreground transition-colors duration-150 hover:border-primary hover:text-primary'
                  }
                >
                  {slotLabel}
                </button>
              );
            })}
          </fieldset>

          {selectedStart !== null ? (
            <div className="flex flex-col gap-md rounded-control border border-border bg-background p-md">
              <div className="grid gap-md sm:grid-cols-2">
                <Field name="publicDuration">
                  <FieldLabel>Длительность</FieldLabel>
                  <Select
                    items={durationOptions}
                    value={activeDurationOption}
                    onValueChange={(nextDuration) => {
                      if (typeof nextDuration === 'string') {
                        setSelectedDurationOption(nextDuration);
                        setIsCheckoutOpen(false);
                      }
                    }}
                  >
                    <SelectTrigger aria-label="Длительность брони">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {durationOptions.map((durationItem) => (
                        <SelectItem key={durationItem.value} value={durationItem.value}>
                          {durationItem.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FieldDescription>
                    Доступно до конца свободного интервала:{' '}
                    {formatDurationLabel(maxDurationMinutes)}.
                  </FieldDescription>
                </Field>

                <div className="rounded-control border border-border bg-card px-md py-3 text-sm">
                  <p className="text-xs font-semibold tracking-wide text-primary uppercase">
                    {quoteQuery.data !== undefined && quoteQuery.data.discountAmount > 0
                      ? 'Итого'
                      : 'Стоимость'}
                  </p>
                  {quoteSummaryContent}
                </div>
              </div>

              <PromoCodeField
                inputName="publicPromoCode"
                promoCodeInput={promoCodeInput}
                appliedPromoCode={appliedPromoCode}
                promoError={promoError}
                onPromoCodeInputChange={setPromoCodeInput}
                onApply={applyPromoCode}
                onClear={clearPromoCode}
              />

              {quoteQuery.data !== undefined &&
              quoteQuery.data.segments.length > 0 &&
              quoteInterval !== null ? (
                <div>
                  <p className="text-sm font-medium text-foreground">Разбивка по сегментам</p>
                  <ul className="mt-xs flex flex-col gap-xs">
                    {quoteQuery.data.segments.map((quoteSegment) => (
                      <li
                        key={`${quoteSegment.from}-${quoteSegment.pricingRuleId}`}
                        className="flex flex-wrap items-center justify-between gap-x-md gap-y-xs rounded-control border border-border bg-card px-md py-2 text-sm"
                      >
                        <span className="font-medium text-foreground">
                          {formatLocalIntervalInTimeZone(
                            quoteSegment.from,
                            quoteSegment.to,
                            businessTimeZone,
                          )}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {quoteSegment.minutes} мин ·{' '}
                          {formatKopecksAsRubles(quoteSegment.pricePerHour)}/час
                        </span>
                        <span className="font-semibold text-foreground">
                          {formatKopecksAsRubles(quoteSegment.amount)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {quoteQuery.isError ? null : (
                <div className="flex justify-end">
                  <Button
                    disabled={
                      quoteQuery.isPending ||
                      quoteQuery.data === undefined ||
                      quoteInterval === null ||
                      sessionQuery.isPending
                    }
                    onClick={() => setIsCheckoutOpen(true)}
                  >
                    Оформить бронь
                  </Button>
                </div>
              )}
            </div>
          ) : null}
        </div>
      );
    }

    bookingContent = (
      <>
        <section className="flex flex-col gap-md rounded-card border border-border bg-card p-lg shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-md">
            <div>
              <p className="text-xs font-semibold tracking-wide text-primary uppercase">
                Онлайн-бронирование
              </p>
              <h1 className="mt-xs text-2xl font-bold text-foreground">{business.name}</h1>
              <p className="mt-xs text-sm text-muted-foreground">
                Выберите зал, дату и свободное время. Время указано в таймзоне бизнеса (
                {business.timezone}). Оплата на месте.
              </p>
            </div>
            {headerActions}
          </div>

          {business.halls.length === 0 ? (
            <EmptyState
              icon={Building2}
              title="Бронирование пока недоступно"
              description="У этого бизнеса сейчас нет активных залов для бронирования. Попробуйте позже или свяжитесь с администратором."
              className="bg-background shadow-none"
            />
          ) : null}
        </section>

        {business.halls.length > 0 ? (
          <>
            <section className="flex flex-col gap-sm">
              <h2 className="text-lg font-semibold text-foreground">1. Выберите зал</h2>
              <div className="grid gap-sm sm:grid-cols-2 lg:grid-cols-3">
                {business.halls.map((hall) => {
                  const isSelected = hall.id === selectedHallId;
                  return (
                    <button
                      key={hall.id}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => selectHall(hall.id)}
                      className={
                        isSelected
                          ? 'flex flex-col gap-xs rounded-card border-2 border-primary bg-card p-md text-left shadow-sm transition-colors duration-150'
                          : 'flex flex-col gap-xs rounded-card border border-border bg-card p-md text-left transition-colors duration-150 hover:border-primary'
                      }
                    >
                      <span className="flex items-center justify-between gap-sm">
                        <span className="text-base font-semibold text-foreground">{hall.name}</span>
                        {isSelected ? (
                          <span className="rounded-full bg-primary/5 px-sm py-0.5 text-xs font-medium text-primary">
                            Выбран
                          </span>
                        ) : null}
                      </span>
                      {hall.description === null ? null : (
                        <span className="text-sm text-muted-foreground">{hall.description}</span>
                      )}
                      <span className="flex flex-wrap items-center gap-sm text-xs text-muted-foreground">
                        <span className="inline-flex items-center gap-xs">
                          <Users aria-hidden="true" className="size-3.5" />
                          {hall.capacity === null
                            ? 'Вместимость не указана'
                            : `до ${hall.capacity} чел.`}
                        </span>
                        <span className="inline-flex items-center gap-xs">
                          <Clock aria-hidden="true" className="size-3.5" />
                          {formatHallWorkingHours(hall)}
                        </span>
                      </span>
                      <span className="text-sm font-semibold text-primary">
                        от {formatKopecksAsRubles(hall.baseHourlyRate)} / час
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="flex flex-col gap-sm rounded-card border border-border bg-card p-lg shadow-sm">
              <h2 className="text-lg font-semibold text-foreground">2. Дата и свободное время</h2>
              <div className="flex flex-col gap-sm sm:flex-row sm:items-end">
                <Field name="publicDate" className="sm:w-48">
                  <FieldLabel>Дата</FieldLabel>
                  <Input
                    name="publicDate"
                    type="date"
                    value={selectedDate}
                    min={todayLocalDate}
                    onChange={(event) => {
                      if (event.target.value !== '') {
                        selectDate(event.target.value);
                      }
                    }}
                  />
                </Field>
                <div className="flex gap-sm overflow-x-auto pb-1">
                  {quickDates.map((localDate) => {
                    const isSelected = localDate === selectedDate;
                    return (
                      <button
                        key={localDate}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => selectDate(localDate)}
                        className={
                          isSelected
                            ? 'min-h-11 shrink-0 rounded-control border border-primary bg-primary px-md py-2 text-sm font-semibold text-on-primary'
                            : 'min-h-11 shrink-0 rounded-control border border-border bg-background px-md py-2 text-sm font-medium text-foreground transition-colors duration-150 hover:border-primary'
                        }
                      >
                        <span className="inline-flex items-center gap-xs">
                          <CalendarDays aria-hidden="true" className="size-3.5" />
                          {formatCalendarDayTitle(localDate, businessTimeZone)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
              <p className="text-xs text-muted-foreground">
                {selectedDate === ''
                  ? 'Выберите дату'
                  : formatLocalDateLong(selectedDate, businessTimeZone)}
                {selectedHall === null ? '' : ` · зал «${selectedHall.name}»`}
              </p>
              <div className="mt-sm">{slotsContent}</div>
            </section>
          </>
        ) : null}
      </>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-lg">
      {bookingContent}

      {isCheckoutOpen &&
      selectedHall !== null &&
      quoteInterval !== null &&
      quoteQuery.data !== undefined ? (
        <PublicBookingCheckoutDialog
          slug={slug}
          businessName={business.name}
          hallId={selectedHall.id}
          hallName={selectedHall.name}
          businessTimeZone={businessTimeZone}
          quoteInterval={quoteInterval}
          quoteBaseAmount={quoteQuery.data.baseAmount}
          quoteDiscountAmount={quoteQuery.data.discountAmount}
          quoteTotalAmount={quoteQuery.data.totalAmount}
          quoteTotalMinutes={quoteQuery.data.totalMinutes}
          appliedPromoCode={appliedPromoCode}
          authSession={authSession}
          onOpenChange={(isOpen) => {
            if (!isOpen) {
              setIsCheckoutOpen(false);
            }
          }}
          onBooked={(createdBooking) => {
            setConfirmedBooking({ booking: createdBooking, hallName: selectedHall.name });
            setIsCheckoutOpen(false);
            setSelectedStartIso(null);
          }}
        />
      ) : null}
    </div>
  );
}
