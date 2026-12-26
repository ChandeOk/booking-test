import {
  type CreateHallInput,
  createHallSchema,
  type Hall,
  type HallSchedule,
  hallScheduleSchema,
  type UpdateHallInput,
  updateHallSchema,
} from '@booking/contracts';
import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api-client';
import { businessQueryKey } from '../businesses/api';

/**
 * Query key of the hall list of a business.
 *
 * @param businessId - Business id from the route.
 * @returns Key `['businesses', 'detail', businessId, 'halls']`.
 * @remarks Prefix key: invalidating it refreshes hall details and schedules too. See {@link http://localhost:3002/docs/features/businesses-and-halls#frontend | Businesses and halls frontend}.
 */
export function hallsQueryKey(businessId: string) {
  return [...businessQueryKey(businessId), 'halls'] as const;
}

/**
 * Query key of a single hall.
 *
 * @param businessId - Business id from the route.
 * @param hallId - Hall id.
 * @returns Key `['businesses', 'detail', businessId, 'halls', hallId]`.
 * @remarks See {@link http://localhost:3002/docs/features/businesses-and-halls#frontend | Businesses and halls frontend}.
 */
export function hallQueryKey(businessId: string, hallId: string) {
  return [...hallsQueryKey(businessId), hallId] as const;
}

/**
 * Query key of a hall weekly schedule.
 *
 * @param businessId - Business id from the route.
 * @param hallId - Hall id.
 * @returns Key `['businesses', 'detail', businessId, 'halls', hallId, 'schedule']`.
 * @remarks See {@link http://localhost:3002/docs/features/schedule#frontend | Schedule frontend}.
 */
export function hallScheduleQueryKey(businessId: string, hallId: string) {
  return [...hallQueryKey(businessId, hallId), 'schedule'] as const;
}

/**
 * TanStack Query options for `GET /api/businesses/:businessId/halls`.
 *
 * @param businessId - Business id from the route.
 * @returns Query options returning `Hall[]`.
 * @remarks See {@link http://localhost:3002/docs/features/businesses-and-halls#frontend | Businesses and halls frontend}.
 */
export function hallsQueryOptions(businessId: string) {
  return queryOptions({
    queryKey: hallsQueryKey(businessId),
    queryFn: () => apiFetch<Hall[]>(`/api/businesses/${businessId}/halls`),
  });
}

/**
 * Hook that lists halls of the business, including deactivated ones.
 *
 * @param businessId - Business id from the route.
 * @returns TanStack Query result of `Hall[]`.
 * @remarks See {@link http://localhost:3002/docs/features/businesses-and-halls#frontend | Businesses and halls frontend}.
 */
export function useHalls(businessId: string) {
  return useQuery(hallsQueryOptions(businessId));
}

/**
 * TanStack Query options for `GET /api/businesses/:businessId/halls/:hallId`.
 *
 * @param businessId - Business id from the route.
 * @param hallId - Hall id from the route.
 * @returns Query options returning the `Hall` entity.
 * @remarks See {@link http://localhost:3002/docs/features/businesses-and-halls#frontend | Businesses and halls frontend}.
 */
export function hallQueryOptions(businessId: string, hallId: string) {
  return queryOptions({
    queryKey: hallQueryKey(businessId, hallId),
    queryFn: () => apiFetch<Hall>(`/api/businesses/${businessId}/halls/${hallId}`),
  });
}

/**
 * Hook that loads a single hall of the business.
 *
 * @param businessId - Business id from the route.
 * @param hallId - Hall id from the route.
 * @returns TanStack Query result of the `Hall` entity.
 * @remarks See {@link http://localhost:3002/docs/features/businesses-and-halls#frontend | Businesses and halls frontend}.
 */
export function useHall(businessId: string, hallId: string) {
  return useQuery(hallQueryOptions(businessId, hallId));
}

/**
 * TanStack Query options for `GET /api/businesses/:businessId/halls/:hallId/schedule`.
 *
 * @param businessId - Business id from the route.
 * @param hallId - Hall id from the route.
 * @returns Query options returning the weekly `HallSchedule`.
 * @remarks See {@link http://localhost:3002/docs/features/schedule#frontend | Schedule frontend}.
 */
export function hallScheduleQueryOptions(businessId: string, hallId: string) {
  return queryOptions({
    queryKey: hallScheduleQueryKey(businessId, hallId),
    queryFn: () => apiFetch<HallSchedule>(`/api/businesses/${businessId}/halls/${hallId}/schedule`),
  });
}

/**
 * Hook that loads the weekly schedule of a hall.
 *
 * @param businessId - Business id from the route.
 * @param hallId - Hall id from the route.
 * @returns TanStack Query result of the weekly `HallSchedule`.
 * @remarks See {@link http://localhost:3002/docs/features/schedule#frontend | Schedule frontend}.
 */
export function useHallSchedule(businessId: string, hallId: string) {
  return useQuery(hallScheduleQueryOptions(businessId, hallId));
}

/**
 * Mutation hook for `POST /api/businesses/:businessId/halls`.
 *
 * @param businessId - Business id from the route.
 * @returns Mutation accepting `{ name, description?, capacity?, baseHourlyRate? }` and resolving to the created `Hall`.
 * @remarks Invalidates the hall list (and nested hall queries) on success. See {@link http://localhost:3002/docs/features/businesses-and-halls#frontend | Businesses and halls frontend}.
 */
export function useCreateHall(businessId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (hallInput: CreateHallInput) =>
      apiFetch<Hall>(`/api/businesses/${businessId}/halls`, {
        method: 'POST',
        body: JSON.stringify(createHallSchema.parse(hallInput)),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: hallsQueryKey(businessId) });
    },
  });
}

/**
 * Mutation hook for `PATCH /api/businesses/:businessId/halls/:hallId`.
 *
 * @param businessId - Business id from the route.
 * @returns Mutation accepting `{ hallId, hallPatch }` and resolving to the updated `Hall`.
 * @remarks Used for edits and for reactivation (`{ isActive: true }`). See {@link http://localhost:3002/docs/features/businesses-and-halls#frontend | Businesses and halls frontend}.
 */
export function useUpdateHall(businessId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (updateInput: { hallId: string; hallPatch: UpdateHallInput }) =>
      apiFetch<Hall>(`/api/businesses/${businessId}/halls/${updateInput.hallId}`, {
        method: 'PATCH',
        body: JSON.stringify(updateHallSchema.parse(updateInput.hallPatch)),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: hallsQueryKey(businessId) });
    },
  });
}

/**
 * Mutation hook for `DELETE /api/businesses/:businessId/halls/:hallId` (soft delete).
 *
 * @param businessId - Business id from the route.
 * @returns Mutation accepting a hall id and resolving to `void`.
 * @remarks Deactivation sets `is_active = false`; the hall stays in the list with an inactive badge. See {@link http://localhost:3002/docs/features/businesses-and-halls#frontend | Businesses and halls frontend}.
 */
export function useDeactivateHall(businessId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (hallId: string) =>
      apiFetch<void>(`/api/businesses/${businessId}/halls/${hallId}`, {
        method: 'DELETE',
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: hallsQueryKey(businessId) });
    },
  });
}

/**
 * Mutation hook for `PUT /api/businesses/:businessId/halls/:hallId/schedule`.
 *
 * @param businessId - Business id from the route.
 * @returns Mutation accepting `{ hallId, schedule }` and resolving to the saved `HallSchedule`.
 * @remarks Stores the saved schedule in the query cache so the editor immediately reflects the server response. See {@link http://localhost:3002/docs/features/schedule#frontend | Schedule frontend}.
 */
export function useSaveSchedule(businessId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (scheduleInput: { hallId: string; schedule: HallSchedule }) =>
      apiFetch<HallSchedule>(
        `/api/businesses/${businessId}/halls/${scheduleInput.hallId}/schedule`,
        {
          method: 'PUT',
          body: JSON.stringify(hallScheduleSchema.parse(scheduleInput.schedule)),
        },
      ),
    onSuccess: (savedSchedule, scheduleInput) => {
      queryClient.setQueryData(
        hallScheduleQueryKey(businessId, scheduleInput.hallId),
        savedSchedule,
      );
    },
  });
}
