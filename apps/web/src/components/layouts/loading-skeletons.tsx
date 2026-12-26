import { Skeleton } from '../ui/skeleton';

interface LoadingLabelProps {
  readonly label: string;
}

function LoadingLabel({ label }: LoadingLabelProps) {
  return <span className="sr-only">{label}</span>;
}

/**
 * Full-page skeleton used by `defaultPendingComponent` while route guards and loaders resolve.
 *
 * @param props - Screen-reader loading label.
 * @returns Page-shaped skeleton with stable layout.
 * @remarks See {@link http://localhost:3002/docs/contributing#ux-audit | UX audit}.
 */
export function PageLoadingSkeleton({ label = 'Загружаем страницу…' }: Partial<LoadingLabelProps>) {
  return (
    <div role="status" aria-busy="true" className="flex flex-col gap-lg">
      <LoadingLabel label={label} />
      <Skeleton className="h-8 w-56" />
      <Skeleton className="h-4 w-full max-w-xl" />
      <div className="grid gap-lg md:grid-cols-3">
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-32 w-full" />
      </div>
    </div>
  );
}

/**
 * Business header skeleton for the admin business layout.
 *
 * @returns Compact header placeholder.
 * @remarks See {@link http://localhost:3002/docs/contributing#ux-audit | UX audit}.
 */
export function BusinessHeaderLoadingSkeleton() {
  return (
    <div role="status" aria-busy="true" className="flex flex-col gap-md">
      <LoadingLabel label="Загружаем бизнес…" />
      <Skeleton className="h-24 w-full" />
      <div className="flex flex-wrap gap-sm">
        <Skeleton className="h-9 w-28" />
        <Skeleton className="h-9 w-36" />
        <Skeleton className="h-9 w-28" />
      </div>
    </div>
  );
}

/**
 * List skeleton with card rows.
 *
 * @param props - Number of placeholder rows and screen-reader label.
 * @returns Stack of card skeletons.
 * @remarks See {@link http://localhost:3002/docs/contributing#ux-audit | UX audit}.
 */
export function CardListLoadingSkeleton({
  count = 3,
  label = 'Загружаем список…',
}: {
  readonly count?: number;
  readonly label?: string;
}) {
  const placeholderKeys = Array.from({ length: count }, (_, placeholderIndex) => placeholderIndex);
  return (
    <div role="status" aria-busy="true" className="flex flex-col gap-sm">
      <LoadingLabel label={label} />
      {placeholderKeys.map((placeholderKey) => (
        <div
          key={placeholderKey}
          className="flex flex-wrap items-center justify-between gap-md rounded-card border border-border bg-card p-md shadow-sm"
        >
          <div className="flex flex-1 flex-col gap-xs">
            <Skeleton className="h-5 w-48" />
            <Skeleton className="h-4 w-72 max-w-full" />
          </div>
          <div className="flex gap-sm">
            <Skeleton className="h-9 w-24" />
            <Skeleton className="h-9 w-24" />
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * Form skeleton for settings and schedule pages.
 *
 * @param props - Screen-reader label.
 * @returns Form-shaped placeholder with stable layout.
 * @remarks See {@link http://localhost:3002/docs/contributing#ux-audit | UX audit}.
 */
export function FormLoadingSkeleton({ label = 'Загружаем форму…' }: Partial<LoadingLabelProps>) {
  return (
    <div
      role="status"
      aria-busy="true"
      className="flex flex-col gap-md rounded-card border border-border bg-card p-lg shadow-sm"
    >
      <LoadingLabel label={label} />
      <Skeleton className="h-5 w-40" />
      <Skeleton className="h-11 w-full" />
      <Skeleton className="h-24 w-full" />
      <div className="flex justify-end">
        <Skeleton className="h-10 w-36" />
      </div>
    </div>
  );
}

/**
 * Delivery-log table skeleton.
 *
 * @param props - Number of placeholder rows and screen-reader label.
 * @returns Table-shaped placeholder.
 * @remarks See {@link http://localhost:3002/docs/contributing#ux-audit | UX audit}.
 */
export function TableLoadingSkeleton({
  rows = 4,
  label = 'Загружаем таблицу…',
}: {
  readonly rows?: number;
  readonly label?: string;
}) {
  const placeholderKeys = Array.from({ length: rows }, (_, placeholderIndex) => placeholderIndex);
  return (
    <div
      role="status"
      aria-busy="true"
      className="overflow-hidden rounded-card border border-border bg-card shadow-sm"
    >
      <LoadingLabel label={label} />
      <div className="grid grid-cols-5 gap-md border-b border-border bg-muted/60 px-md py-sm">
        {placeholderKeys.slice(0, 5).map((placeholderKey) => (
          <Skeleton key={placeholderKey} className="h-4 w-full" />
        ))}
      </div>
      {placeholderKeys.map((placeholderKey) => (
        <div
          key={placeholderKey}
          className="grid grid-cols-5 gap-md border-b border-border/70 px-md py-sm last:border-b-0"
        >
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-2/3" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-1/2" />
        </div>
      ))}
    </div>
  );
}

/**
 * Calendar grid skeleton shown while bookings, availability and schedules are loading.
 *
 * @returns Axis and hall columns placeholder.
 * @remarks See {@link http://localhost:3002/docs/contributing#ux-audit | UX audit}.
 */
export function CalendarLoadingSkeleton() {
  const rowKeys = [0, 1, 2, 3, 4, 5];
  return (
    <div
      role="status"
      aria-busy="true"
      className="flex flex-col gap-sm rounded-card border border-border bg-card p-md shadow-sm"
    >
      <LoadingLabel label="Загружаем расписание, брони и доступность…" />
      <Skeleton className="h-10 w-full" />
      <div className="grid grid-cols-[56px_repeat(3,minmax(0,1fr))] gap-xs">
        {rowKeys.map((rowKey) => (
          <div key={rowKey} className="contents">
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Public booking page skeleton with hall cards, date picker and time slots.
 *
 * @returns Mobile-first public page placeholder.
 * @remarks See {@link http://localhost:3002/docs/contributing#ux-audit | UX audit}.
 */
export function PublicBookingLoadingSkeleton() {
  return (
    <section
      role="status"
      aria-busy="true"
      className="mx-auto flex w-full max-w-5xl flex-col gap-lg"
    >
      <LoadingLabel label="Загружаем страницу бронирования…" />
      <Skeleton className="h-40 w-full" />
      <div className="grid gap-sm sm:grid-cols-2 lg:grid-cols-3">
        <Skeleton className="h-36 w-full" />
        <Skeleton className="h-36 w-full" />
        <Skeleton className="h-36 w-full" />
      </div>
      <Skeleton className="h-56 w-full" />
    </section>
  );
}
