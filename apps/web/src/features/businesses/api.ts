import {
  type AuthSession,
  type Business,
  type BusinessMembership,
  type CreateBusinessInput,
  createBusinessSchema,
  type MemberBusiness,
  type SlugAvailabilityResponse,
  type UpdateBusinessInput,
  updateBusinessSchema,
} from '@booking/contracts';
import {
  type QueryClient,
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { apiFetch } from '../../lib/api-client';
import { sessionQueryKey } from '../auth/session';

/**
 * Root query key of every business and hall query.
 *
 * @remarks Invalidating `['businesses']` refreshes the `/mine` list, business details, halls and schedules. See {@link http://localhost:3002/docs/features/businesses-and-halls#frontend | Businesses and halls frontend}.
 */
export const businessesQueryKey = ['businesses'] as const;

/**
 * Query key of a single business.
 *
 * @param businessId - Business id.
 * @returns Key `['businesses', 'detail', businessId]`.
 * @remarks See {@link http://localhost:3002/docs/features/businesses-and-halls#frontend | Businesses and halls frontend}.
 */
export function businessQueryKey(businessId: string) {
  return [...businessesQueryKey, 'detail', businessId] as const;
}

/**
 * Query key of the current user's businesses (`GET /api/businesses/mine`).
 *
 * @returns Key `['businesses', 'mine']`.
 * @remarks See {@link http://localhost:3002/docs/features/businesses-and-halls#frontend | Businesses and halls frontend}.
 */
export function myBusinessesQueryKey() {
  return [...businessesQueryKey, 'mine'] as const;
}

/**
 * Query key of a slug availability check.
 *
 * @param slug - Normalized slug being checked.
 * @param excludeBusinessId - Business whose own slug is treated as available.
 * @returns Key including the slug and excluded business id.
 * @remarks See {@link http://localhost:3002/docs/features/businesses-and-halls#slug | Business slug}.
 */
export function slugAvailabilityQueryKey(slug: string, excludeBusinessId?: string) {
  return [...businessesQueryKey, 'slug-availability', slug, excludeBusinessId ?? null] as const;
}

/**
 * TanStack Query options for `GET /api/businesses/mine`.
 *
 * @returns Query options returning `MemberBusiness[]`.
 * @remarks See {@link http://localhost:3002/docs/features/businesses-and-halls#frontend | Businesses and halls frontend}.
 */
export function myBusinessesQueryOptions() {
  return queryOptions({
    queryKey: myBusinessesQueryKey(),
    queryFn: () => apiFetch<MemberBusiness[]>('/api/businesses/mine'),
    staleTime: 30_000,
  });
}

/**
 * Hook that lists businesses available to the signed-in user with their roles.
 *
 * @returns TanStack Query result of `MemberBusiness[]`.
 * @remarks See {@link http://localhost:3002/docs/features/businesses-and-halls#frontend | Businesses and halls frontend}.
 */
export function useMyBusinesses() {
  return useQuery(myBusinessesQueryOptions());
}

/**
 * TanStack Query options for `GET /api/businesses/:businessId`.
 *
 * @param businessId - Business id from the route.
 * @returns Query options returning the `Business` entity.
 * @remarks See {@link http://localhost:3002/docs/features/businesses-and-halls#frontend | Businesses and halls frontend}.
 */
export function businessQueryOptions(businessId: string) {
  return queryOptions({
    queryKey: businessQueryKey(businessId),
    queryFn: () => apiFetch<Business>(`/api/businesses/${businessId}`),
  });
}

/**
 * Hook that loads a single business of the current tenant.
 *
 * @param businessId - Business id from the route.
 * @returns TanStack Query result of the `Business` entity.
 * @remarks See {@link http://localhost:3002/docs/features/businesses-and-halls#frontend | Businesses and halls frontend}.
 */
export function useBusiness(businessId: string) {
  return useQuery(businessQueryOptions(businessId));
}

/**
 * TanStack Query options for `GET /api/businesses/slug-available`.
 *
 * @param slug - Normalized slug validated by `businessSlugSchema`.
 * @param excludeBusinessId - Business whose own slug should be reported as available (settings form).
 * @returns Query options returning `{ slug, available }`.
 * @remarks See {@link http://localhost:3002/docs/features/businesses-and-halls#slug | Business slug}.
 */
export function slugAvailabilityQueryOptions(slug: string, excludeBusinessId?: string) {
  return queryOptions({
    queryKey: slugAvailabilityQueryKey(slug, excludeBusinessId),
    queryFn: () => {
      const searchParams = new URLSearchParams({ slug });
      if (excludeBusinessId !== undefined) {
        searchParams.set('excludeBusinessId', excludeBusinessId);
      }
      return apiFetch<SlugAvailabilityResponse>(
        `/api/businesses/slug-available?${searchParams.toString()}`,
      );
    },
    staleTime: 15_000,
  });
}

/**
 * Hook that checks slug availability while the slug passes local validation.
 *
 * @param slug - Normalized slug validated by `businessSlugSchema`.
 * @param options - `enabled` flag and optional `excludeBusinessId` of the current business.
 * @returns TanStack Query result of `{ slug, available }`.
 * @remarks See {@link http://localhost:3002/docs/features/businesses-and-halls#slug | Business slug}.
 */
export function useSlugAvailability(
  slug: string,
  options: { readonly enabled: boolean; readonly excludeBusinessId?: string },
) {
  return useQuery({
    ...slugAvailabilityQueryOptions(slug, options.excludeBusinessId),
    enabled: options.enabled,
  });
}

/**
 * Keeps the cached auth session memberships in sync after a business is created or renamed, so router
 * `beforeLoad` guards do not redirect to `/admin` while the session query is only marked stale.
 *
 * @param queryClient - Shared TanStack Query client.
 * @param business - Created or updated business.
 * @param newMembershipRole - Role to add when the user was not a member yet (owner on creation).
 * @remarks `ensureQueryData` in `beforeLoad` returns cached data even when stale, so invalidation alone is not enough. See {@link http://localhost:3002/docs/features/onboarding#steps | Onboarding steps}.
 */
function syncSessionMembershipWithBusiness(
  queryClient: QueryClient,
  business: Business,
  newMembershipRole?: BusinessMembership['role'],
): void {
  queryClient.setQueryData<AuthSession | null>(sessionQueryKey, (currentSession) => {
    if (currentSession === undefined || currentSession === null) {
      return currentSession;
    }
    const existingMembership = currentSession.memberships.find(
      (membership) => membership.businessId === business.id,
    );
    const membershipRole = existingMembership?.role ?? newMembershipRole;
    if (membershipRole === undefined) {
      return currentSession;
    }
    const otherMemberships = currentSession.memberships.filter(
      (membership) => membership.businessId !== business.id,
    );
    const memberships: BusinessMembership[] = [
      ...otherMemberships,
      { businessId: business.id, businessName: business.name, role: membershipRole },
    ].sort((leftMembership, rightMembership) =>
      leftMembership.businessName.localeCompare(rightMembership.businessName),
    );
    return { ...currentSession, memberships };
  });
}

/**
 * Mutation hook for `POST /api/businesses`: creates a business with the current user as owner.
 *
 * @returns Mutation accepting `{ name, slug, timezone? }` and resolving to the created `Business`.
 * @remarks Invalidates business queries and the auth session (memberships) on success. See {@link http://localhost:3002/docs/features/onboarding#steps | Onboarding steps}.
 */
export function useCreateBusiness() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (businessInput: CreateBusinessInput) =>
      apiFetch<Business>('/api/businesses', {
        method: 'POST',
        body: JSON.stringify(createBusinessSchema.parse(businessInput)),
      }),
    onSuccess: async (createdBusiness) => {
      syncSessionMembershipWithBusiness(queryClient, createdBusiness, 'owner');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: businessesQueryKey }),
        queryClient.invalidateQueries({ queryKey: sessionQueryKey }),
      ]);
    },
  });
}

/**
 * Mutation hook for `PATCH /api/businesses/:businessId` (owner only).
 *
 * @param businessId - Business id from the route.
 * @returns Mutation accepting `{ name?, slug?, timezone? }` and resolving to the updated `Business`.
 * @remarks Updates the cached business, invalidates the business list and the session so the switcher shows the new name. See {@link http://localhost:3002/docs/features/businesses-and-halls#frontend | Businesses and halls frontend}.
 */
export function useUpdateBusiness(businessId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (businessPatch: UpdateBusinessInput) =>
      apiFetch<Business>(`/api/businesses/${businessId}`, {
        method: 'PATCH',
        body: JSON.stringify(updateBusinessSchema.parse(businessPatch)),
      }),
    onSuccess: async (updatedBusiness) => {
      queryClient.setQueryData(businessQueryKey(businessId), updatedBusiness);
      syncSessionMembershipWithBusiness(queryClient, updatedBusiness);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: businessesQueryKey }),
        queryClient.invalidateQueries({ queryKey: sessionQueryKey }),
      ]);
    },
  });
}
