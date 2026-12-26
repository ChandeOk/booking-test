import type { Booking, Hall, HallSchedule, HallScheduleDay } from '@booking/contracts';
import { useQueries } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { ChevronLeft, ChevronRight, Layers } from 'lucide-react';
import { type MouseEvent, useEffect, useState } from 'react';
import {
  CalendarLoadingSkeleton,
  CardListLoadingSkeleton,
} from '../../components/layouts/loading-skeletons';
import {
  Alert,
  Button,
  buttonClassName,
  EmptyState,
  Input,
  Popover,
  PopoverClose,
  PopoverContent,
  PopoverDescription,
  PopoverTitle,
} from '../../components/ui';
import {
  addLocalDays,
  buildUtcIntervalFromLocalInput,
  formatCalendarDayTitle,
  formatLocalDateLong,
  formatLocalIntervalInTimeZone,
  formatLocalTimeInTimeZone,
  formatWeekRangeLabel,
  getLocalDateInTimeZone,
  getLocalDayRangeUtc,
  getLocalMinuteOfDay,
  getLocalWeekday,
  getTodayDateInTimeZone,
  getWeekRangeUtc,
} from '../../lib/business-time';
import { formatKopecksAsRubles } from '../../lib/money';
import { useBusiness } from '../businesses/api';
import { getHallErrorMessage } from '../halls/hall-error-messages';
import { hallScheduleQueryOptions, useHalls } from '../halls/queries';
import { formatMinuteOfDay } from '../halls/schedule-time';
import { BookingCancelDialog } from './booking-cancel-dialog';
import { getBookingErrorMessage } from './booking-error-messages';
import { BookingFormDialog, type BookingFormPrefill } from './booking-form-dialog';
import {
  BOOKING_SOURCE_LABELS,
  BOOKING_STATUS_LABELS,
  formatDurationLabel,
  getBookingDurationMinutes,
} from './booking-format';
import { useAvailability, useBookings } from './queries';

const SLOT_MINUTES = 30;
const SLOT_HEIGHT_PX = 28;
const PIXELS_PER_MINUTE = SLOT_HEIGHT_PX / SLOT_MINUTES;
const TIME_AXIS_COLUMN_WIDTH = 56;
const DEFAULT_AXIS_START_MINUTE = 600;
const DEFAULT_AXIS_END_MINUTE = 1320;
const MINUTES_PER_DAY = 1440;

/**
 * Props of {@link AdminCalendarPage}.
 *
 * @remarks See {@link http://localhost:3002/docs/features/admin-calendar | Admin calendar}.
 */
export interface AdminCalendarPageProps {
  readonly businessId: string;
}

function computeAxisBounds(
  displayedDates: readonly string[],
  businessTimeZone: string,
  activeHalls: readonly Hall[],
  scheduleByHallId: ReadonlyMap<string, HallSchedule>,
): { startMinute: number; endMinute: number; hasWorkingHours: boolean } {
  let earliestOpeningMinute = MINUTES_PER_DAY;
  let latestClosingMinute = 0;
  let hasWorkingHours = false;
  for (const hall of activeHalls) {
    const hallSchedule = scheduleByHallId.get(hall.id);
    if (hallSchedule === undefined) {
      continue;
    }
    for (const localDate of displayedDates) {
      const weekday = getLocalWeekday(localDate, businessTimeZone);
      const scheduleDay = hallSchedule.days.find((day) => day.dayOfWeek === weekday);
      if (scheduleDay?.isWorking === true) {
        hasWorkingHours = true;
        earliestOpeningMinute = Math.min(earliestOpeningMinute, scheduleDay.opensAtMinute);
        latestClosingMinute = Math.max(latestClosingMinute, scheduleDay.closesAtMinute);
      }
    }
  }
  if (!hasWorkingHours) {
    return {
      startMinute: DEFAULT_AXIS_START_MINUTE,
      endMinute: DEFAULT_AXIS_END_MINUTE,
      hasWorkingHours: false,
    };
  }
  const startMinute = Math.max(0, Math.floor(earliestOpeningMinute / SLOT_MINUTES) * SLOT_MINUTES);
  const endMinute = Math.min(
    MINUTES_PER_DAY,
    Math.ceil(latestClosingMinute / SLOT_MINUTES) * SLOT_MINUTES,
  );
  return {
    startMinute,
    endMinute:
      endMinute > startMinute ? endMinute : Math.min(MINUTES_PER_DAY, startMinute + SLOT_MINUTES),
    hasWorkingHours: true,
  };
}

function isSlotInsideWorkingHours(
  hallSchedule: HallSchedule | undefined,
  weekday: number,
  slotMinute: number,
): boolean {
  const scheduleDay: HallScheduleDay | undefined = hallSchedule?.days.find(
    (day) => day.dayOfWeek === weekday,
  );
  if (scheduleDay === undefined || !scheduleDay.isWorking) {
    return false;
  }
  return (
    slotMinute >= scheduleDay.opensAtMinute &&
    slotMinute + SLOT_MINUTES <= scheduleDay.closesAtMinute
  );
}

/**
 * Admin calendar of all active halls: day/week views with a 30-minute axis, hall columns, booking blocks,
 * clickable free slots, current-time indicator and booking card popover.
 *
 * @param props - Business id from the route.
 * @returns Unified calendar with create/reschedule/cancel dialogs.
 * @remarks Free slots and clickable cells come from `GET /api/businesses/:businessId/availability`; booking blocks come from `GET /api/businesses/:businessId/bookings` (only `confirmed` bookings are rendered). Data refetches every 30 seconds; mutations invalidate bookings and availability. Desktops get day and week modes; on narrow screens the day mode is shown and the week toggle is hidden. See {@link http://localhost:3002/docs/features/admin-calendar | Admin calendar}.
 */
export function AdminCalendarPage({ businessId }: AdminCalendarPageProps) {
  const businessQuery = useBusiness(businessId);
  const hallsQuery = useHalls(businessId);
  const timezone = businessQuery.data?.timezone ?? 'Europe/Moscow';

  const [viewMode, setViewMode] = useState<'day' | 'week'>('day');
  const [anchorDate, setAnchorDate] = useState('');
  const [currentInstant, setCurrentInstant] = useState(() => new Date());
  const [selectedBooking, setSelectedBooking] = useState<Booking | null>(null);
  const [selectedAnchorElement, setSelectedAnchorElement] = useState<HTMLElement | null>(null);
  const [createPrefill, setCreatePrefill] = useState<BookingFormPrefill | null>(null);
  const [rescheduleBooking, setRescheduleBooking] = useState<Booking | null>(null);
  const [cancelBooking, setCancelBooking] = useState<Booking | null>(null);

  useEffect(() => {
    if (anchorDate === '' && businessQuery.data !== undefined) {
      setAnchorDate(getTodayDateInTimeZone(businessQuery.data.timezone));
    }
  }, [anchorDate, businessQuery.data]);

  useEffect(() => {
    const intervalId = window.setInterval(() => setCurrentInstant(new Date()), 30_000);
    return () => window.clearInterval(intervalId);
  }, []);

  const effectiveAnchorDate = anchorDate === '' ? getTodayDateInTimeZone(timezone) : anchorDate;
  const weekRange = viewMode === 'week' ? getWeekRangeUtc(effectiveAnchorDate, timezone) : null;
  const dayRange = getLocalDayRangeUtc(effectiveAnchorDate, timezone);
  const calendarRange =
    viewMode === 'week' && weekRange !== null
      ? { from: weekRange.from, to: weekRange.to }
      : dayRange;
  const range = calendarRange ?? {
    from: `${effectiveAnchorDate}T00:00:00.000Z`,
    to: `${effectiveAnchorDate}T23:59:59.000Z`,
  };
  const displayedDates =
    viewMode === 'week' && weekRange !== null ? weekRange.dates : [effectiveAnchorDate];

  const allHalls = hallsQuery.data ?? [];
  const activeHalls = allHalls.filter((hall) => hall.isActive);
  const hallNamesById = new Map(allHalls.map((hall) => [hall.id, hall.name]));

  const bookingsQuery = useBookings(businessId, range);
  const availabilityQuery = useAvailability(businessId, range);
  const scheduleQueries = useQueries({
    queries: activeHalls.map((hall) => hallScheduleQueryOptions(businessId, hall.id)),
  });
  const scheduleByHallId = new Map<string, HallSchedule>();
  activeHalls.forEach((hall, hallIndex) => {
    const hallSchedule = scheduleQueries[hallIndex]?.data;
    if (hallSchedule !== undefined) {
      scheduleByHallId.set(hall.id, hallSchedule);
    }
  });

  const axisBounds = computeAxisBounds(displayedDates, timezone, activeHalls, scheduleByHallId);
  const axisSlots: number[] = [];
  for (
    let slotMinute = axisBounds.startMinute;
    slotMinute < axisBounds.endMinute;
    slotMinute += SLOT_MINUTES
  ) {
    axisSlots.push(slotMinute);
  }
  const bodyHeight = axisSlots.length * SLOT_HEIGHT_PX;

  const confirmedBookings = (bookingsQuery.data ?? []).filter(
    (booking) => booking.status === 'confirmed',
  );
  const freeIntervalsByHall = new Map<string, { fromMs: number; toMs: number }[]>();
  for (const hallAvailability of availabilityQuery.data?.halls ?? []) {
    freeIntervalsByHall.set(
      hallAvailability.hallId,
      hallAvailability.intervals.map((freeInterval) => ({
        fromMs: new Date(freeInterval.from).getTime(),
        toMs: new Date(freeInterval.to).getTime(),
      })),
    );
  }

  const dayRangeMsByDate = new Map<string, { fromMs: number; toMs: number }>();
  for (const localDate of displayedDates) {
    const localDayRange = getLocalDayRangeUtc(localDate, timezone);
    if (localDayRange !== null) {
      dayRangeMsByDate.set(localDate, {
        fromMs: new Date(localDayRange.from).getTime(),
        toMs: new Date(localDayRange.to).getTime(),
      });
    }
  }

  const todayLocalDate = getLocalDateInTimeZone(currentInstant.toISOString(), timezone);
  const currentMinuteOfDay = getLocalMinuteOfDay(currentInstant.toISOString(), timezone);
  const isCurrentTimeVisible =
    displayedDates.includes(todayLocalDate) &&
    currentMinuteOfDay >= axisBounds.startMinute &&
    currentMinuteOfDay <= axisBounds.endMinute;
  const currentTimeTop = (currentMinuteOfDay - axisBounds.startMinute) * PIXELS_PER_MINUTE;

  const liveSelectedBooking =
    selectedBooking === null
      ? null
      : ((bookingsQuery.data ?? []).find((booking) => booking.id === selectedBooking.id) ??
        selectedBooking);

  const isLoadingCalendar =
    bookingsQuery.isPending ||
    availabilityQuery.isPending ||
    scheduleQueries.some((query) => query.isPending);

  function changeAnchorDate(direction: -1 | 1): void {
    const stepDays = viewMode === 'week' ? 7 * direction : direction;
    const nextDate = addLocalDays(effectiveAnchorDate, stepDays, timezone);
    if (nextDate !== null) {
      setAnchorDate(nextDate);
    }
  }

  function handleSlotClick(hallId: string, localDate: string, startsAtMinute: number): void {
    setSelectedBooking(null);
    setSelectedAnchorElement(null);
    setCreatePrefill({ hallId, localDate, startsAtMinute });
  }

  function handleBookingSelect(booking: Booking, anchorElement: HTMLElement): void {
    setSelectedBooking(booking);
    setSelectedAnchorElement(anchorElement);
  }

  function closeBookingPopover(): void {
    const anchorElement = selectedAnchorElement;
    setSelectedBooking(null);
    setSelectedAnchorElement(null);
    if (anchorElement !== null) {
      anchorElement.focus();
    }
  }

  function getVisibleBlockPosition(
    booking: Booking,
    localDate: string,
  ): { readonly top: number; readonly height: number } | null {
    const localDayRange = dayRangeMsByDate.get(localDate);
    if (localDayRange === undefined) {
      return null;
    }
    const bookingStartMs = new Date(booking.startsAt).getTime();
    const bookingEndMs = new Date(booking.endsAt).getTime();
    if (bookingStartMs >= localDayRange.toMs || bookingEndMs <= localDayRange.fromMs) {
      return null;
    }
    const clippedStartMs = Math.max(bookingStartMs, localDayRange.fromMs);
    const clippedEndMs = Math.min(bookingEndMs, localDayRange.toMs);
    const startMinute =
      clippedStartMs === localDayRange.fromMs
        ? 0
        : getLocalMinuteOfDay(new Date(clippedStartMs).toISOString(), timezone);
    const endMinute =
      clippedEndMs === localDayRange.toMs
        ? MINUTES_PER_DAY
        : getLocalMinuteOfDay(new Date(clippedEndMs).toISOString(), timezone);
    const visibleStartMinute = Math.max(axisBounds.startMinute, startMinute);
    const visibleEndMinute = Math.min(axisBounds.endMinute, endMinute);
    if (visibleEndMinute <= visibleStartMinute) {
      return null;
    }
    return {
      top: (visibleStartMinute - axisBounds.startMinute) * PIXELS_PER_MINUTE,
      height: Math.max((visibleEndMinute - visibleStartMinute) * PIXELS_PER_MINUTE, 16),
    };
  }

  function isSlotFreeForHall(hallId: string, localDate: string, slotMinute: number): boolean {
    if (availabilityQuery.data === undefined) {
      return false;
    }
    const slotInterval = buildUtcIntervalFromLocalInput(
      localDate,
      slotMinute,
      SLOT_MINUTES,
      timezone,
    );
    if (slotInterval === null) {
      return false;
    }
    const slotStartMs = new Date(slotInterval.startsAt).getTime();
    const slotEndMs = new Date(slotInterval.endsAt).getTime();
    const freeIntervals = freeIntervalsByHall.get(hallId) ?? [];
    return freeIntervals.some(
      (freeInterval) => freeInterval.fromMs <= slotStartMs && slotEndMs <= freeInterval.toMs,
    );
  }

  function handleBookingBlockClick(event: MouseEvent<HTMLButtonElement>, booking: Booking): void {
    event.stopPropagation();
    handleBookingSelect(booking, event.currentTarget);
  }

  const periodLabel =
    viewMode === 'week' && weekRange !== null
      ? formatWeekRangeLabel(weekRange.dates, timezone)
      : formatLocalDateLong(effectiveAnchorDate, timezone);
  const dayColumnMinWidth = displayedDates.length === 1 ? 220 : 168;
  const gridTemplateColumns = `${TIME_AXIS_COLUMN_WIDTH}px repeat(${displayedDates.length}, minmax(${dayColumnMinWidth}px, 1fr))`;

  return (
    <section className="flex flex-col gap-md">
      <div className="flex flex-wrap items-start justify-between gap-md">
        <div className="flex flex-wrap items-center gap-sm">
          <Button
            variant="ghost"
            size="sm"
            aria-label="Предыдущий период"
            onClick={() => changeAnchorDate(-1)}
          >
            <ChevronLeft aria-hidden="true" className="size-4" />
            Назад
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setAnchorDate(getTodayDateInTimeZone(timezone))}
          >
            Сегодня
          </Button>
          <Button
            variant="ghost"
            size="sm"
            aria-label="Следующий период"
            onClick={() => changeAnchorDate(1)}
          >
            Вперёд
            <ChevronRight aria-hidden="true" className="size-4" />
          </Button>
          <Input
            type="date"
            name="calendarDate"
            aria-label="Дата календаря"
            className="w-40"
            value={effectiveAnchorDate}
            onChange={(event) => {
              if (event.target.value !== '') {
                setAnchorDate(event.target.value);
              }
            }}
          />
        </div>

        <fieldset className="hidden items-center gap-xs rounded-control bg-muted p-xs md:inline-flex">
          <legend className="sr-only">Режим календаря</legend>
          <Button
            size="sm"
            variant={viewMode === 'day' ? 'primary' : 'ghost'}
            aria-pressed={viewMode === 'day'}
            onClick={() => setViewMode('day')}
          >
            День
          </Button>
          <Button
            size="sm"
            variant={viewMode === 'week' ? 'primary' : 'ghost'}
            aria-pressed={viewMode === 'week'}
            onClick={() => setViewMode('week')}
          >
            Неделя
          </Button>
        </fieldset>
      </div>

      <div className="flex flex-wrap items-baseline justify-between gap-sm">
        <h2 className="text-lg font-semibold text-foreground capitalize">{periodLabel}</h2>
        <p className="text-sm text-muted-foreground">
          Таймзона бизнеса: {timezone} · шаг 30 минут · клик по свободному слоту — новая бронь
        </p>
      </div>
      <p className="text-xs text-muted-foreground md:hidden">
        На узком экране доступен дневной режим; переключатель «День / Неделя» появляется на широком
        экране.
      </p>

      <ul className="flex flex-wrap items-center gap-md text-xs text-muted-foreground">
        <li className="flex items-center gap-xs">
          <span className="inline-block h-3 w-5 rounded-sm border border-primary bg-primary/15" />
          Подтверждённая бронь
        </li>
        <li className="flex items-center gap-xs">
          <span className="inline-block h-3 w-5 rounded-sm border border-border bg-card" />
          Свободный слот (кликабелен)
        </li>
        <li className="flex items-center gap-xs">
          <span className="inline-block h-3 w-5 rounded-sm border border-border bg-muted" />
          Занято или нерабочие часы
        </li>
        <li className="flex items-center gap-xs">
          <span className="inline-block h-0.5 w-5 bg-accent" />
          Текущее время
        </li>
      </ul>

      {hallsQuery.isPending ? <CardListLoadingSkeleton label="Загружаем залы…" count={2} /> : null}

      {hallsQuery.isError ? (
        <div className="rounded-card border border-border bg-card p-lg shadow-sm">
          <p role="alert" className="text-sm text-destructive">
            {getHallErrorMessage(hallsQuery.error)}
          </p>
          <Button
            variant="secondary"
            size="sm"
            className="mt-md"
            onClick={() => {
              void hallsQuery.refetch();
            }}
          >
            Повторить
          </Button>
        </div>
      ) : null}

      {hallsQuery.isSuccess && activeHalls.length === 0 ? (
        <EmptyState
          icon={Layers}
          title="Нет активных залов"
          description="Календарь показывает только активные залы. Создайте зал или активируйте существующий."
          action={
            <Link
              to="/admin/$businessId/halls"
              params={{ businessId }}
              className={buttonClassName({ size: 'sm' })}
            >
              Перейти к залам
            </Link>
          }
        />
      ) : null}

      {hallsQuery.isSuccess && activeHalls.length > 0 ? (
        <>
          {bookingsQuery.isError ? (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-sm rounded-control border border-destructive/30 bg-card px-md py-sm text-sm text-destructive"
            >
              <span>{getBookingErrorMessage(bookingsQuery.error)}</span>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  void bookingsQuery.refetch();
                }}
              >
                Повторить
              </Button>
            </div>
          ) : null}
          {availabilityQuery.isError ? (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-sm rounded-control border border-destructive/30 bg-card px-md py-sm text-sm text-destructive"
            >
              <span>{getBookingErrorMessage(availabilityQuery.error)}</span>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  void availabilityQuery.refetch();
                }}
              >
                Повторить
              </Button>
            </div>
          ) : null}
          {isLoadingCalendar ? <CalendarLoadingSkeleton /> : null}
          {!isLoadingCalendar && !axisBounds.hasWorkingHours ? (
            <Alert variant="warning">
              В выбранном периоде у активных залов нет рабочих часов по расписанию — слоты
              недоступны для бронирования.
            </Alert>
          ) : null}

          {isLoadingCalendar ? null : (
            <div className="overflow-x-auto rounded-card border border-border bg-card shadow-sm">
              <div className="min-w-max">
                <div
                  className="grid border-b border-border bg-background/60"
                  style={{ gridTemplateColumns }}
                >
                  <div className="sticky left-0 z-20 border-r border-border bg-card" />
                  {displayedDates.map((localDate) => (
                    <div
                      key={localDate}
                      className="flex flex-col border-r border-border last:border-r-0"
                    >
                      <div className="flex h-9 items-center justify-center border-b border-border px-sm text-sm font-semibold text-foreground">
                        {formatCalendarDayTitle(localDate, timezone)}
                      </div>
                      <div className="flex h-8">
                        {activeHalls.map((hall) => (
                          <div
                            key={hall.id}
                            className="flex min-w-0 flex-1 items-center justify-center border-l border-border/60 px-xs text-center text-xs font-medium text-muted-foreground first:border-l-0"
                            title={hall.name}
                          >
                            <span className="truncate">{hall.name}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="grid" style={{ gridTemplateColumns }}>
                  <div className="sticky left-0 z-20 border-r border-border bg-card">
                    {axisSlots.map((slotMinute) => (
                      <div
                        key={slotMinute}
                        style={{ height: `${SLOT_HEIGHT_PX}px` }}
                        className="relative border-b border-border/40 pr-2 text-right text-[11px] leading-none text-muted-foreground"
                      >
                        {slotMinute % 60 === 0 ? (
                          <span className="absolute -top-1.5 right-2 bg-card px-0.5">
                            {formatMinuteOfDay(slotMinute)}
                          </span>
                        ) : null}
                      </div>
                    ))}
                  </div>

                  {displayedDates.map((localDate) => {
                    const weekday = getLocalWeekday(localDate, timezone);
                    return (
                      <div
                        key={localDate}
                        className="relative border-r border-border last:border-r-0"
                      >
                        <div className="relative flex" style={{ height: `${bodyHeight}px` }}>
                          {activeHalls.map((hall) => {
                            const hallSchedule = scheduleByHallId.get(hall.id);
                            const hallBookings = confirmedBookings.filter(
                              (booking) => booking.hallId === hall.id,
                            );
                            return (
                              <div
                                key={hall.id}
                                className="relative min-w-0 flex-1 border-l border-border/60 first:border-l-0"
                              >
                                {axisSlots.map((slotMinute) => {
                                  const isFree = isSlotFreeForHall(hall.id, localDate, slotMinute);
                                  const isWorkingSlot = isSlotInsideWorkingHours(
                                    hallSchedule,
                                    weekday,
                                    slotMinute,
                                  );
                                  let slotClassName =
                                    'block w-full border-b border-border/40 bg-muted/40 transition-colors duration-150';
                                  if (isFree) {
                                    slotClassName =
                                      'block w-full cursor-pointer border-b border-border/40 bg-card transition-colors duration-150 hover:bg-primary/5 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring';
                                  } else if (isWorkingSlot) {
                                    slotClassName =
                                      'block w-full border-b border-border/40 bg-muted/70 transition-colors duration-150';
                                  }
                                  return (
                                    <button
                                      key={slotMinute}
                                      type="button"
                                      disabled={!isFree}
                                      aria-label={
                                        isFree
                                          ? `Свободный слот: ${hall.name}, ${formatCalendarDayTitle(localDate, timezone)}, ${formatMinuteOfDay(slotMinute)}`
                                          : `Недоступный слот: ${hall.name}, ${formatCalendarDayTitle(localDate, timezone)}, ${formatMinuteOfDay(slotMinute)}`
                                      }
                                      style={{ height: `${SLOT_HEIGHT_PX}px` }}
                                      className={slotClassName}
                                      onClick={() =>
                                        handleSlotClick(hall.id, localDate, slotMinute)
                                      }
                                    />
                                  );
                                })}

                                {hallBookings.map((booking) => {
                                  const blockPosition = getVisibleBlockPosition(booking, localDate);
                                  if (blockPosition === null) {
                                    return null;
                                  }
                                  return (
                                    <button
                                      key={booking.id}
                                      type="button"
                                      style={{
                                        top: `${blockPosition.top}px`,
                                        height: `${blockPosition.height}px`,
                                      }}
                                      className="absolute right-0.5 left-0.5 z-10 flex flex-col overflow-hidden rounded-control border border-primary bg-primary/15 px-1.5 py-0.5 text-left text-xs text-primary shadow-sm transition-colors duration-150 hover:bg-primary/25 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                                      onClick={(event) => handleBookingBlockClick(event, booking)}
                                    >
                                      <span className="truncate font-semibold">
                                        {booking.clientName}
                                      </span>
                                      <span className="truncate text-[11px]">
                                        {formatLocalTimeInTimeZone(booking.startsAt, timezone)}–
                                        {formatLocalTimeInTimeZone(booking.endsAt, timezone)}
                                      </span>
                                      {booking.discountAmount > 0 ? (
                                        <span className="truncate text-[11px] font-medium">
                                          −{formatKopecksAsRubles(booking.discountAmount)}
                                        </span>
                                      ) : null}
                                    </button>
                                  );
                                })}
                              </div>
                            );
                          })}

                          {isCurrentTimeVisible && todayLocalDate === localDate ? (
                            <div
                              aria-hidden="true"
                              className="pointer-events-none absolute right-0 left-0 z-20 border-t-2 border-accent"
                              style={{ top: `${currentTimeTop}px` }}
                            >
                              <span className="absolute -top-[5px] -left-1 size-2 rounded-full bg-accent" />
                            </div>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </>
      ) : null}

      {liveSelectedBooking !== null && selectedAnchorElement !== null ? (
        <Popover
          open
          onOpenChange={(isOpen) => {
            if (!isOpen) {
              closeBookingPopover();
            }
          }}
        >
          <PopoverContent
            anchor={selectedAnchorElement}
            side="right"
            align="start"
            sideOffset={8}
            className="w-80"
          >
            <PopoverTitle>{liveSelectedBooking.clientName}</PopoverTitle>
            <PopoverDescription>
              {hallNamesById.get(liveSelectedBooking.hallId) ?? 'Зал'} ·{' '}
              {formatLocalIntervalInTimeZone(
                liveSelectedBooking.startsAt,
                liveSelectedBooking.endsAt,
                timezone,
              )}{' '}
              · {formatDurationLabel(getBookingDurationMinutes(liveSelectedBooking))}
            </PopoverDescription>

            <dl className="mt-md flex flex-col gap-xs text-sm">
              <div className="flex items-center justify-between gap-md">
                <dt className="text-muted-foreground">Телефон</dt>
                <dd className="font-medium text-foreground">
                  <a
                    href={`tel:${liveSelectedBooking.clientPhone}`}
                    className="text-primary hover:underline"
                  >
                    {liveSelectedBooking.clientPhone}
                  </a>
                </dd>
              </div>
              {liveSelectedBooking.discountAmount > 0 ? (
                <>
                  <div className="flex items-center justify-between gap-md">
                    <dt className="text-muted-foreground">База</dt>
                    <dd className="text-foreground">
                      {formatKopecksAsRubles(liveSelectedBooking.baseAmount)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-md">
                    <dt className="text-muted-foreground">Скидка</dt>
                    <dd className="font-medium text-primary">
                      −{formatKopecksAsRubles(liveSelectedBooking.discountAmount)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-md">
                    <dt className="text-muted-foreground">Итого</dt>
                    <dd className="font-semibold text-foreground">
                      {formatKopecksAsRubles(liveSelectedBooking.totalAmount)}
                    </dd>
                  </div>
                </>
              ) : (
                <div className="flex items-center justify-between gap-md">
                  <dt className="text-muted-foreground">Стоимость</dt>
                  <dd className="font-semibold text-foreground">
                    {formatKopecksAsRubles(liveSelectedBooking.totalAmount)}
                  </dd>
                </div>
              )}
              <div className="flex items-center justify-between gap-md">
                <dt className="text-muted-foreground">Статус</dt>
                <dd>
                  <span className="rounded-full bg-primary/5 px-sm py-0.5 text-xs font-medium text-primary">
                    {BOOKING_STATUS_LABELS[liveSelectedBooking.status]}
                  </span>
                </dd>
              </div>
              <div className="flex items-center justify-between gap-md">
                <dt className="text-muted-foreground">Источник</dt>
                <dd className="text-foreground">
                  {BOOKING_SOURCE_LABELS[liveSelectedBooking.source]}
                </dd>
              </div>
            </dl>

            <div className="mt-md flex flex-wrap items-center justify-end gap-sm">
              {liveSelectedBooking.status === 'confirmed' ? (
                <>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      const bookingToReschedule = liveSelectedBooking;
                      setSelectedBooking(null);
                      setSelectedAnchorElement(null);
                      setRescheduleBooking(bookingToReschedule);
                    }}
                  >
                    Перенести
                  </Button>
                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={() => {
                      const bookingToCancel = liveSelectedBooking;
                      setSelectedBooking(null);
                      setSelectedAnchorElement(null);
                      setCancelBooking(bookingToCancel);
                    }}
                  >
                    Отменить
                  </Button>
                </>
              ) : null}
              <PopoverClose onClick={closeBookingPopover}>Закрыть</PopoverClose>
            </div>
          </PopoverContent>
        </Popover>
      ) : null}

      {createPrefill !== null ? (
        <BookingFormDialog
          open
          mode="create"
          businessId={businessId}
          businessTimeZone={timezone}
          halls={activeHalls}
          prefill={createPrefill}
          onOpenChange={(isOpen) => {
            if (!isOpen) {
              setCreatePrefill(null);
            }
          }}
        />
      ) : null}

      {rescheduleBooking !== null ? (
        <BookingFormDialog
          open
          mode="reschedule"
          businessId={businessId}
          businessTimeZone={timezone}
          halls={activeHalls}
          booking={rescheduleBooking}
          onOpenChange={(isOpen) => {
            if (!isOpen) {
              setRescheduleBooking(null);
            }
          }}
        />
      ) : null}

      {cancelBooking !== null ? (
        <BookingCancelDialog
          open
          businessId={businessId}
          businessTimeZone={timezone}
          hallName={hallNamesById.get(cancelBooking.hallId) ?? 'Зал'}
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
