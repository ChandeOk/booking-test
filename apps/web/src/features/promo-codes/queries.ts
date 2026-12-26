import {
  type CreatePromoCodeInput,
  createPromoCodeSchema,
  type PromoCode,
  type UpdatePromoCodeInput,
  updatePromoCodeSchema,
} from '@booking/contracts';
import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api-client';
import { businessQueryKey } from '../businesses/api';

/**
 * Query key of the promo code list of a business.
 *
 * @param businessId - Business id from the route.
 * @returns Key `['businesses', 'detail', businessId, 'promo-codes']`.
 * @remarks Prefix key: invalidating it refreshes the promo code list. See {@link http://localhost:3002/docs/features/promo-codes#frontend | Promo codes frontend}.
 */
export function promoCodesQueryKey(businessId: string) {
  return [...businessQueryKey(businessId), 'promo-codes'] as const;
}

/**
 * TanStack Query options for `GET /api/businesses/:businessId/promo-codes`.
 *
 * @param businessId - Business id from the route.
 * @returns Query options returning `PromoCode[]` including deactivated codes.
 * @remarks See {@link http://localhost:3002/docs/features/promo-codes#frontend | Promo codes frontend}.
 */
export function promoCodesQueryOptions(businessId: string) {
  return queryOptions({
    queryKey: promoCodesQueryKey(businessId),
    queryFn: () => apiFetch<PromoCode[]>(`/api/businesses/${businessId}/promo-codes`),
  });
}

/**
 * Hook that lists promo codes of the business.
 *
 * @param businessId - Business id from the route.
 * @returns TanStack Query result of `PromoCode[]`.
 * @remarks Also reused by the reschedule dialog to resolve the code of a locked promo. See {@link http://localhost:3002/docs/features/promo-codes#frontend | Promo codes frontend}.
 */
export function usePromoCodes(businessId: string) {
  return useQuery(promoCodesQueryOptions(businessId));
}

/**
 * Mutation hook for `POST /api/businesses/:businessId/promo-codes`.
 *
 * @param businessId - Business id from the route.
 * @returns Mutation accepting `CreatePromoCodeInput` and resolving to the created `PromoCode`.
 * @remarks Invalidates the promo code list on success. See {@link http://localhost:3002/docs/features/promo-codes#frontend | Promo codes frontend}.
 */
export function useCreatePromoCode(businessId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (promoCodeInput: CreatePromoCodeInput) =>
      apiFetch<PromoCode>(`/api/businesses/${businessId}/promo-codes`, {
        method: 'POST',
        body: JSON.stringify(createPromoCodeSchema.parse(promoCodeInput)),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: promoCodesQueryKey(businessId) }),
  });
}

/**
 * Mutation hook for `PATCH /api/businesses/:businessId/promo-codes/:promoCodeId`.
 *
 * @param businessId - Business id from the route.
 * @returns Mutation accepting `{ promoCodeId, promoCodePatch }` and resolving to the updated `PromoCode`.
 * @remarks Invalidates the promo code list on success. See {@link http://localhost:3002/docs/features/promo-codes#frontend | Promo codes frontend}.
 */
export function useUpdatePromoCode(businessId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (updateInput: { promoCodeId: string; promoCodePatch: UpdatePromoCodeInput }) =>
      apiFetch<PromoCode>(`/api/businesses/${businessId}/promo-codes/${updateInput.promoCodeId}`, {
        method: 'PATCH',
        body: JSON.stringify(updatePromoCodeSchema.parse(updateInput.promoCodePatch)),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: promoCodesQueryKey(businessId) }),
  });
}

/**
 * Mutation hook for `DELETE /api/businesses/:businessId/promo-codes/:promoCodeId` (soft deactivation).
 *
 * @param businessId - Business id from the route.
 * @returns Mutation accepting a promo code id and resolving to `void`.
 * @remarks The code row and its redemption history are kept; the code can be activated again via PATCH. See {@link http://localhost:3002/docs/features/promo-codes#frontend | Promo codes frontend}.
 */
export function useDeactivatePromoCode(businessId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (promoCodeId: string) =>
      apiFetch<void>(`/api/businesses/${businessId}/promo-codes/${promoCodeId}`, {
        method: 'DELETE',
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: promoCodesQueryKey(businessId) }),
  });
}
