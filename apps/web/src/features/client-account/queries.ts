import {
  type CancelBookingInput,
  type ClientBooking,
  cancelBookingSchema,
  type MyBookingsFilter,
} from '@booking/contracts';
import {
  type QueryClient,
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { apiFetch } from '../../lib/api-client';

/**
 * Query key of the client bookings list for a filter tab.
 *
 * @param filter - Filter tab: `upcoming`, `past` or `cancelled`.
 * @returns Key `['me', 'bookings', filter]`.
 * @remarks See {@link http://localhost:3002/docs/features/client-account#api | Client account API}.
 */
export function myBookingsQueryKey(filter: MyBookingsFilter) {
  return ['me', 'bookings', filter] as const;
}

/**
 * Prefix key of all client booking queries (used for invalidation).
 *
 * @returns Key prefix `['me', 'bookings']`.
 * @remarks See {@link http://localhost:3002/docs/features/client-account#api | Client account API}.
 */
export function myBookingsPrefix() {
  return ['me', 'bookings'] as const;
}

/**
 * TanStack Query options for `GET /api/me/bookings?filter=...`.
 *
 * @param filter - Filter tab: `upcoming`, `past` or `cancelled`.
 * @returns Query options returning `ClientBooking[]` with business and hall names.
 * @remarks See {@link http://localhost:3002/docs/features/client-account#filters | Client account filters}.
 */
export function myBookingsQueryOptions(filter: MyBookingsFilter) {
  return queryOptions({
    queryKey: myBookingsQueryKey(filter),
    queryFn: () => {
      const searchParams = new URLSearchParams({ filter });
      return apiFetch<ClientBooking[]>(`/api/me/bookings?${searchParams.toString()}`);
    },
    staleTime: 15_000,
  });
}

/**
 * Hook that lists the client bookings of the selected filter tab.
 *
 * @param filter - Filter tab: `upcoming`, `past` or `cancelled`.
 * @returns TanStack Query result of `ClientBooking[]`.
 * @remarks See {@link http://localhost:3002/docs/features/client-account#filters | Client account filters}.
 */
export function useMyBookings(filter: MyBookingsFilter) {
  return useQuery(myBookingsQueryOptions(filter));
}

/**
 * TanStack Query options for `GET /api/me/bookings/:bookingId`.
 *
 * @param bookingId - Booking id; pass an empty string to disable the query.
 * @returns Query options returning one `ClientBooking`.
 * @remarks See {@link http://localhost:3002/docs/features/client-account#api | Client account API}.
 */
export function myBookingQueryOptions(bookingId: string) {
  return queryOptions({
    queryKey: ['me', 'bookings', 'detail', bookingId] as const,
    queryFn: () => apiFetch<ClientBooking>(`/api/me/bookings/${bookingId}`),
    enabled: bookingId !== '',
  });
}

/**
 * Hook that loads one own booking by id.
 *
 * @param bookingId - Booking id.
 * @returns TanStack Query result of `ClientBooking`.
 * @remarks See {@link http://localhost:3002/docs/features/client-account#api | Client account API}.
 */
export function useMyBooking(bookingId: string) {
  return useQuery(myBookingQueryOptions(bookingId));
}

async function invalidateAfterClientCancellation(queryClient: QueryClient): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: myBookingsPrefix() }),
    queryClient.invalidateQueries({ queryKey: ['public', 'availability'] }),
    queryClient.invalidateQueries({ queryKey: ['businesses'] }),
  ]);
}

/**
 * Mutation hook for `POST /api/me/bookings/:bookingId/cancel`.
 *
 * @returns Mutation accepting `{ bookingId, cancelInput }` and resolving to the cancelled `ClientBooking`.
 * @remarks Invalidates the client bookings list, public availability and admin business queries so the freed slot is visible everywhere. See {@link http://localhost:3002/docs/features/client-account#cancel | Client cancellation}.
 */
export function useCancelMyBooking() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (cancelRequest: { bookingId: string; cancelInput: CancelBookingInput }) =>
      apiFetch<ClientBooking>(`/api/me/bookings/${cancelRequest.bookingId}/cancel`, {
        method: 'POST',
        body: JSON.stringify(cancelBookingSchema.parse(cancelRequest.cancelInput)),
      }),
    onSuccess: () => invalidateAfterClientCancellation(queryClient),
  });
}
