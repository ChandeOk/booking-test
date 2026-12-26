import {
  type AvailabilityResponse,
  type Booking,
  type CreatePublicBookingInput,
  createPublicBookingSchema,
  type PublicBusiness,
  type QuoteResponse,
  quoteRequestSchema,
} from '@booking/contracts';
import {
  type QueryClient,
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { ApiRequestError, apiFetch } from '../../lib/api-client';

/**
 * UTC range of the selected public calendar day.
 *
 * @remarks See {@link http://localhost:3002/docs/features/public-booking#frontend | Public booking frontend}.
 */
export interface PublicDateRange {
  readonly from: string;
  readonly to: string;
}

/**
 * Query key of the public business profile.
 *
 * @param slug - Public business slug.
 * @returns Key `['public', 'business', slug]`.
 * @remarks See {@link http://localhost:3002/docs/features/public-booking#frontend | Public booking frontend}.
 */
export function publicBusinessQueryKey(slug: string) {
  return ['public', 'business', slug] as const;
}

/**
 * TanStack Query options for `GET /api/public/businesses/:slug`.
 *
 * @param slug - Public business slug.
 * @returns Query options returning `PublicBusiness` (active halls, schedules, base rates).
 * @remarks See {@link http://localhost:3002/docs/features/public-booking#frontend | Public booking frontend}.
 */
export function publicBusinessQueryOptions(slug: string) {
  return queryOptions({
    queryKey: publicBusinessQueryKey(slug),
    queryFn: () => apiFetch<PublicBusiness>(`/api/public/businesses/${encodeURIComponent(slug)}`),
    staleTime: 60_000,
  });
}

/**
 * Hook that loads the public business profile.
 *
 * @param slug - Public business slug.
 * @returns TanStack Query result of `PublicBusiness`.
 * @remarks See {@link http://localhost:3002/docs/features/public-booking#frontend | Public booking frontend}.
 */
export function usePublicBusiness(slug: string) {
  return useQuery(publicBusinessQueryOptions(slug));
}

/**
 * Query key of public availability of a hall for a day range.
 *
 * @param slug - Public business slug.
 * @param hallId - Active hall id.
 * @param range - UTC range `{ from, to }`.
 * @returns Key including slug, hall and range.
 * @remarks See {@link http://localhost:3002/docs/features/public-booking#frontend | Public booking frontend}.
 */
export function publicAvailabilityQueryKey(slug: string, hallId: string, range: PublicDateRange) {
  return ['public', 'availability', slug, hallId, range.from, range.to] as const;
}

/**
 * Prefix key of all public availability queries of a slug (used for invalidation).
 *
 * @param slug - Public business slug.
 * @returns Key prefix `['public', 'availability', slug]`.
 * @remarks See {@link http://localhost:3002/docs/features/public-booking#frontend | Public booking frontend}.
 */
export function publicAvailabilityPrefix(slug: string) {
  return ['public', 'availability', slug] as const;
}

/**
 * TanStack Query options for `GET /api/public/businesses/:slug/availability`.
 *
 * @param slug - Public business slug.
 * @param hallId - Active hall id.
 * @param range - UTC range `{ from, to }` of the selected day.
 * @returns Query options returning `AvailabilityResponse` for the hall.
 * @remarks See {@link http://localhost:3002/docs/features/public-booking#frontend | Public booking frontend}.
 */
export function publicAvailabilityQueryOptions(
  slug: string,
  hallId: string,
  range: PublicDateRange,
) {
  return queryOptions({
    queryKey: publicAvailabilityQueryKey(slug, hallId, range),
    queryFn: () => {
      const searchParams = new URLSearchParams({ from: range.from, to: range.to, hallId });
      return apiFetch<AvailabilityResponse>(
        `/api/public/businesses/${encodeURIComponent(slug)}/availability?${searchParams.toString()}`,
      );
    },
    staleTime: 10_000,
  });
}

/**
 * Hook that loads free intervals of the selected hall for the selected day.
 *
 * @param slug - Public business slug.
 * @param hallId - Active hall id (pass an empty string to disable the query).
 * @param range - UTC day range or `null` while the date is not ready.
 * @returns TanStack Query result of `AvailabilityResponse`.
 * @remarks See {@link http://localhost:3002/docs/features/public-booking#frontend | Public booking frontend}.
 */
export function usePublicAvailability(slug: string, hallId: string, range: PublicDateRange | null) {
  return useQuery({
    ...publicAvailabilityQueryOptions(slug, hallId, range ?? { from: '', to: '' }),
    enabled: hallId !== '' && range !== null,
  });
}

/**
 * TanStack Query options for `POST /api/public/businesses/:slug/pricing/quote`.
 *
 * @param slug - Public business slug.
 * @param hallId - Active hall id.
 * @param quoteInterval - UTC interval `{ startsAt, endsAt }` aligned to whole minutes.
 * @param promoCode - Optional normalized promo code; inapplicable codes fail with `422 PROMO_CODE_*`.
 * @returns Query options returning `QuoteResponse`; quote errors are not retried.
 * @remarks See {@link http://localhost:3002/docs/features/public-booking#frontend | Public booking frontend} and {@link http://localhost:3002/docs/features/promo-codes#frontend | Promo codes frontend}.
 */
export function publicQuoteQueryOptions(
  slug: string,
  hallId: string,
  quoteInterval: { readonly startsAt: string; readonly endsAt: string },
  promoCode?: string,
) {
  return queryOptions({
    queryKey: [
      'public',
      'quote',
      slug,
      hallId,
      quoteInterval.startsAt,
      quoteInterval.endsAt,
      promoCode ?? null,
    ] as const,
    queryFn: () =>
      apiFetch<QuoteResponse>(`/api/public/businesses/${encodeURIComponent(slug)}/pricing/quote`, {
        method: 'POST',
        body: JSON.stringify(
          quoteRequestSchema.parse({
            hallId,
            startsAt: quoteInterval.startsAt,
            endsAt: quoteInterval.endsAt,
            promoCode,
          }),
        ),
      }),
    retry: false,
    staleTime: 15_000,
  });
}

/**
 * Hook that calculates the public quote for the selected slot and duration, optionally with a promo code.
 *
 * @param slug - Public business slug.
 * @param hallId - Active hall id.
 * @param quoteInterval - UTC interval or `null` while no slot is selected.
 * @param promoCode - Optional normalized promo code applied to the quote.
 * @returns TanStack Query result of `QuoteResponse`.
 * @remarks See {@link http://localhost:3002/docs/features/public-booking#frontend | Public booking frontend} and {@link http://localhost:3002/docs/features/promo-codes#frontend | Promo codes frontend}.
 */
export function usePublicQuote(
  slug: string,
  hallId: string,
  quoteInterval: { readonly startsAt: string; readonly endsAt: string } | null,
  promoCode?: string,
) {
  return useQuery({
    ...publicQuoteQueryOptions(
      slug,
      hallId,
      quoteInterval ?? { startsAt: '', endsAt: '' },
      promoCode,
    ),
    enabled: hallId !== '' && quoteInterval !== null,
  });
}

async function invalidateAfterPublicBookingChange(
  queryClient: QueryClient,
  slug: string,
): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: publicAvailabilityPrefix(slug) }),
    queryClient.invalidateQueries({ queryKey: ['me', 'bookings'] }),
  ]);
}

/**
 * Mutation hook for `POST /api/public/businesses/:slug/bookings`.
 *
 * @param slug - Public business slug.
 * @returns Mutation accepting `{ hallId, startsAt, endsAt, clientName }` and resolving to the created `Booking`.
 * @remarks Invalidates public availability on success and on `409 BOOKING_SLOT_TAKEN`, so the slot grid refreshes and offers another time. See {@link http://localhost:3002/docs/features/public-booking#flow | Public booking flow}.
 */
export function useCreatePublicBooking(slug: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (bookingInput: CreatePublicBookingInput) =>
      apiFetch<Booking>(`/api/public/businesses/${encodeURIComponent(slug)}/bookings`, {
        method: 'POST',
        body: JSON.stringify(createPublicBookingSchema.parse(bookingInput)),
      }),
    onSuccess: () => invalidateAfterPublicBookingChange(queryClient, slug),
    onError: (error) => {
      if (error instanceof ApiRequestError && error.code === 'BOOKING_SLOT_TAKEN') {
        void invalidateAfterPublicBookingChange(queryClient, slug);
      }
    },
  });
}
