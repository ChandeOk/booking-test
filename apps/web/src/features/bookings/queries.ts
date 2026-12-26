import {
  type AvailabilityResponse,
  type Booking,
  type CancelBookingInput,
  type CreateAdminBookingInput,
  cancelBookingSchema,
  createAdminBookingSchema,
  type QuoteResponse,
  type RescheduleBookingInput,
  rescheduleBookingSchema,
} from '@booking/contracts';
import {
  type QueryClient,
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { ApiRequestError, apiFetch } from '../../lib/api-client';
import { businessQueryKey } from '../businesses/api';

/**
 * UTC range of the visible calendar period.
 *
 * @remarks See {@link http://localhost:3002/docs/features/admin-calendar#queries | Calendar queries}.
 */
export interface BookingDateRange {
  readonly from: string;
  readonly to: string;
}

/**
 * Query key of bookings for a business and range.
 *
 * @param businessId - Business id from the route.
 * @param range - UTC range `{ from, to }`.
 * @returns Key `['businesses', 'detail', businessId, 'bookings', from, to]`.
 * @remarks See {@link http://localhost:3002/docs/features/admin-calendar#queries | Calendar queries}.
 */
export function bookingsQueryKey(businessId: string, range: BookingDateRange) {
  return [...businessQueryKey(businessId), 'bookings', range.from, range.to] as const;
}

/**
 * Prefix key of all booking queries of a business (used for invalidation).
 *
 * @param businessId - Business id from the route.
 * @returns Key prefix `['businesses', 'detail', businessId, 'bookings']`.
 * @remarks See {@link http://localhost:3002/docs/features/admin-calendar#queries | Calendar queries}.
 */
export function bookingsQueryPrefix(businessId: string) {
  return [...businessQueryKey(businessId), 'bookings'] as const;
}

/**
 * Query key of availability for a business and range.
 *
 * @param businessId - Business id from the route.
 * @param range - UTC range `{ from, to }`.
 * @param hallId - Optional hall filter.
 * @returns Key including the range and optional hall id.
 * @remarks See {@link http://localhost:3002/docs/features/admin-calendar#queries | Calendar queries}.
 */
export function availabilityQueryKey(businessId: string, range: BookingDateRange, hallId?: string) {
  return [
    ...businessQueryKey(businessId),
    'availability',
    range.from,
    range.to,
    hallId ?? null,
  ] as const;
}

/**
 * Prefix key of all availability queries of a business (used for invalidation).
 *
 * @param businessId - Business id from the route.
 * @returns Key prefix `['businesses', 'detail', businessId, 'availability']`.
 * @remarks See {@link http://localhost:3002/docs/features/admin-calendar#queries | Calendar queries}.
 */
export function availabilityQueryPrefix(businessId: string) {
  return [...businessQueryKey(businessId), 'availability'] as const;
}

/**
 * TanStack Query options for `GET /api/businesses/:businessId/bookings?from=&to=`.
 *
 * @param businessId - Business id from the route.
 * @param range - UTC range `{ from, to }`.
 * @returns Query options returning `Booking[]`; refetches in the background every 30 seconds.
 * @remarks See {@link http://localhost:3002/docs/features/admin-calendar#queries | Calendar queries}.
 */
export function bookingsQueryOptions(businessId: string, range: BookingDateRange) {
  return queryOptions({
    queryKey: bookingsQueryKey(businessId, range),
    queryFn: () => {
      const searchParams = new URLSearchParams({ from: range.from, to: range.to });
      return apiFetch<Booking[]>(
        `/api/businesses/${businessId}/bookings?${searchParams.toString()}`,
      );
    },
    staleTime: 10_000,
    refetchInterval: 30_000,
  });
}

/**
 * Hook that loads bookings of the visible calendar range.
 *
 * @param businessId - Business id from the route.
 * @param range - UTC range `{ from, to }`.
 * @returns TanStack Query result of `Booking[]`.
 * @remarks See {@link http://localhost:3002/docs/features/admin-calendar#queries | Calendar queries}.
 */
export function useBookings(businessId: string, range: BookingDateRange) {
  return useQuery(bookingsQueryOptions(businessId, range));
}

/**
 * TanStack Query options for `GET /api/businesses/:businessId/availability?from=&to=&hallId=`.
 *
 * @param businessId - Business id from the route.
 * @param range - UTC range `{ from, to }`.
 * @param hallId - Optional hall filter.
 * @returns Query options returning `AvailabilityResponse`; refetches every 30 seconds.
 * @remarks See {@link http://localhost:3002/docs/features/admin-calendar#queries | Calendar queries}.
 */
export function availabilityQueryOptions(
  businessId: string,
  range: BookingDateRange,
  hallId?: string,
) {
  return queryOptions({
    queryKey: availabilityQueryKey(businessId, range, hallId),
    queryFn: () => {
      const searchParams = new URLSearchParams({ from: range.from, to: range.to });
      if (hallId !== undefined) {
        searchParams.set('hallId', hallId);
      }
      return apiFetch<AvailabilityResponse>(
        `/api/businesses/${businessId}/availability?${searchParams.toString()}`,
      );
    },
    staleTime: 10_000,
    refetchInterval: 30_000,
  });
}

/**
 * Hook that loads free intervals of active halls for the visible calendar range.
 *
 * @param businessId - Business id from the route.
 * @param range - UTC range `{ from, to }`.
 * @returns TanStack Query result of `AvailabilityResponse`.
 * @remarks See {@link http://localhost:3002/docs/features/admin-calendar#queries | Calendar queries}.
 */
export function useAvailability(businessId: string, range: BookingDateRange) {
  return useQuery(availabilityQueryOptions(businessId, range));
}

async function invalidateBookingQueries(
  queryClient: QueryClient,
  businessId: string,
): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: bookingsQueryPrefix(businessId) }),
    queryClient.invalidateQueries({ queryKey: availabilityQueryPrefix(businessId) }),
  ]);
}

function isSlotConflictError(error: unknown): boolean {
  return error instanceof ApiRequestError && error.code === 'BOOKING_SLOT_TAKEN';
}

/**
 * Mutation hook for `POST /api/businesses/:businessId/bookings`.
 *
 * @param businessId - Business id from the route.
 * @returns Mutation accepting `CreateAdminBookingInput` and resolving to the created `Booking`.
 * @remarks Invalidates bookings and availability on success and also on `409 BOOKING_SLOT_TAKEN`, so a stale calendar grid refreshes after a conflict. See {@link http://localhost:3002/docs/features/admin-calendar#queries | Calendar queries}.
 */
export function useCreateBooking(businessId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (bookingInput: CreateAdminBookingInput) =>
      apiFetch<Booking>(`/api/businesses/${businessId}/bookings`, {
        method: 'POST',
        body: JSON.stringify(createAdminBookingSchema.parse(bookingInput)),
      }),
    onSuccess: () => invalidateBookingQueries(queryClient, businessId),
    onError: (error) => {
      if (isSlotConflictError(error)) {
        void invalidateBookingQueries(queryClient, businessId);
      }
    },
  });
}

/**
 * Mutation hook for `PATCH /api/businesses/:businessId/bookings/:bookingId` (reschedule).
 *
 * @param businessId - Business id from the route.
 * @returns Mutation accepting `{ bookingId, rescheduleInput }` and resolving to the updated `Booking`.
 * @remarks Refreshes bookings and availability; a slot conflict also triggers invalidation. See {@link http://localhost:3002/docs/features/admin-calendar#queries | Calendar queries}.
 */
export function useRescheduleBooking(businessId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (rescheduleRequest: {
      bookingId: string;
      rescheduleInput: RescheduleBookingInput;
    }) =>
      apiFetch<Booking>(`/api/businesses/${businessId}/bookings/${rescheduleRequest.bookingId}`, {
        method: 'PATCH',
        body: JSON.stringify(rescheduleBookingSchema.parse(rescheduleRequest.rescheduleInput)),
      }),
    onSuccess: () => invalidateBookingQueries(queryClient, businessId),
    onError: (error) => {
      if (isSlotConflictError(error)) {
        void invalidateBookingQueries(queryClient, businessId);
      }
    },
  });
}

/**
 * Query key of the reschedule preview quote of a booking.
 *
 * @param businessId - Business id from the route.
 * @param bookingId - Booking id being rescheduled.
 * @param quoteInterval - New UTC interval `{ startsAt, endsAt }`.
 * @returns Key `['businesses', 'detail', businessId, 'bookings', bookingId, 'reschedule-quote', startsAt, endsAt]`.
 * @remarks See {@link http://localhost:3002/docs/features/promo-codes#reschedule | Promo code reschedule policy}.
 */
export function rescheduleQuoteQueryKey(
  businessId: string,
  bookingId: string,
  quoteInterval: { readonly startsAt: string; readonly endsAt: string },
) {
  return [
    ...bookingsQueryPrefix(businessId),
    bookingId,
    'reschedule-quote',
    quoteInterval.startsAt,
    quoteInterval.endsAt,
  ] as const;
}

/**
 * Hook that previews the price of a reschedule with the booking's locked promo code recalculated.
 *
 * @param businessId - Business id from the route.
 * @param bookingId - Booking id being rescheduled.
 * @param quoteInterval - New UTC interval or `null` while the dialog inputs are incomplete.
 * @returns TanStack Query result of `QuoteResponse` calling `POST /api/businesses/:businessId/bookings/:bookingId/quote`.
 * @remarks The locked promo code is recalculated without re-checking expiry, limit, activity or minimum amount, matching what `PATCH /bookings/:bookingId` will store. See {@link http://localhost:3002/docs/features/promo-codes#reschedule | Promo code reschedule policy}.
 */
export function useRescheduleQuote(
  businessId: string,
  bookingId: string,
  quoteInterval: { readonly startsAt: string; readonly endsAt: string } | null,
) {
  return useQuery({
    queryKey: rescheduleQuoteQueryKey(
      businessId,
      bookingId,
      quoteInterval ?? { startsAt: '', endsAt: '' },
    ),
    queryFn: () =>
      apiFetch<QuoteResponse>(`/api/businesses/${businessId}/bookings/${bookingId}/quote`, {
        method: 'POST',
        body: JSON.stringify(
          rescheduleBookingSchema.parse({
            startsAt: quoteInterval?.startsAt ?? '',
            endsAt: quoteInterval?.endsAt ?? '',
          }),
        ),
      }),
    enabled: quoteInterval !== null,
    retry: false,
    staleTime: 15_000,
  });
}

/**
 * Mutation hook for `POST /api/businesses/:businessId/bookings/:bookingId/cancel`.
 *
 * @param businessId - Business id from the route.
 * @returns Mutation accepting `{ bookingId, cancelInput }` and resolving to the cancelled `Booking`.
 * @remarks Invalidates bookings and availability, so the freed slot becomes clickable immediately. See {@link http://localhost:3002/docs/features/admin-calendar#queries | Calendar queries}.
 */
export function useCancelBooking(businessId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (cancelRequest: { bookingId: string; cancelInput: CancelBookingInput }) =>
      apiFetch<Booking>(
        `/api/businesses/${businessId}/bookings/${cancelRequest.bookingId}/cancel`,
        {
          method: 'POST',
          body: JSON.stringify(cancelBookingSchema.parse(cancelRequest.cancelInput)),
        },
      ),
    onSuccess: () => invalidateBookingQueries(queryClient, businessId),
  });
}
