import {
  type CreatePricingRuleInput,
  createPricingRuleSchema,
  type PricingRule,
  type QuoteResponse,
  quoteRequestSchema,
  type UpdatePricingRuleInput,
  updatePricingRuleSchema,
} from '@booking/contracts';
import {
  type QueryClient,
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { apiFetch } from '../../lib/api-client';
import { hallQueryKey } from '../halls/queries';

/**
 * Query key of the pricing rule list of a hall.
 *
 * @param businessId - Business id from the route.
 * @param hallId - Hall id from the route.
 * @returns Key `['businesses', 'detail', businessId, 'halls', hallId, 'pricing-rules']`.
 * @remarks See {@link http://localhost:3002/docs/features/pricing#frontend | Pricing frontend}.
 */
export function pricingRulesQueryKey(businessId: string, hallId: string) {
  return [...hallQueryKey(businessId, hallId), 'pricing-rules'] as const;
}

/**
 * Query key of an admin quote for a concrete interval and optional promo code.
 *
 * @param businessId - Business id from the route.
 * @param hallId - Hall id from the route.
 * @param startsAt - Inclusive start instant (ISO-8601).
 * @param endsAt - Exclusive end instant (ISO-8601).
 * @param promoCode - Optional normalized promo code applied to the quote.
 * @returns Key including the interval and promo code.
 * @remarks See {@link http://localhost:3002/docs/features/pricing#frontend | Pricing frontend} and {@link http://localhost:3002/docs/features/promo-codes#frontend | Promo codes frontend}.
 */
export function pricingQuoteQueryKey(
  businessId: string,
  hallId: string,
  startsAt: string,
  endsAt: string,
  promoCode?: string,
) {
  return [
    ...hallQueryKey(businessId, hallId),
    'quote',
    startsAt,
    endsAt,
    promoCode ?? null,
  ] as const;
}

function pricingQuotePrefix(businessId: string, hallId: string) {
  return [...hallQueryKey(businessId, hallId), 'quote'] as const;
}

/**
 * TanStack Query options for `GET /api/businesses/:businessId/halls/:hallId/pricing-rules`.
 *
 * @param businessId - Business id from the route.
 * @param hallId - Hall id from the route.
 * @returns Query options returning `PricingRule[]`.
 * @remarks See {@link http://localhost:3002/docs/features/pricing#frontend | Pricing frontend}.
 */
export function pricingRulesQueryOptions(businessId: string, hallId: string) {
  return queryOptions({
    queryKey: pricingRulesQueryKey(businessId, hallId),
    queryFn: () =>
      apiFetch<PricingRule[]>(`/api/businesses/${businessId}/halls/${hallId}/pricing-rules`),
  });
}

/**
 * Hook that lists pricing rules of a hall.
 *
 * @param businessId - Business id from the route.
 * @param hallId - Hall id from the route.
 * @returns TanStack Query result of `PricingRule[]`.
 * @remarks See {@link http://localhost:3002/docs/features/pricing#frontend | Pricing frontend}.
 */
export function usePricingRules(businessId: string, hallId: string) {
  return useQuery(pricingRulesQueryOptions(businessId, hallId));
}

/**
 * TanStack Query options for `POST /api/businesses/:businessId/pricing/quote`.
 *
 * @param businessId - Business id from the route.
 * @param hallId - Hall id being quoted.
 * @param quoteInterval - UTC interval `{ startsAt, endsAt }` aligned to whole minutes.
 * @param promoCode - Optional normalized promo code; inapplicable codes fail with `422 PROMO_CODE_*`.
 * @returns Query options returning `QuoteResponse`; quote errors are not retried.
 * @remarks See {@link http://localhost:3002/docs/features/pricing#frontend | Pricing frontend} and {@link http://localhost:3002/docs/features/promo-codes#frontend | Promo codes frontend}.
 */
export function pricingQuoteQueryOptions(
  businessId: string,
  hallId: string,
  quoteInterval: { readonly startsAt: string; readonly endsAt: string },
  promoCode?: string,
) {
  return queryOptions({
    queryKey: pricingQuoteQueryKey(
      businessId,
      hallId,
      quoteInterval.startsAt,
      quoteInterval.endsAt,
      promoCode,
    ),
    queryFn: () =>
      apiFetch<QuoteResponse>(`/api/businesses/${businessId}/pricing/quote`, {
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
 * Hook that calculates a quote when the interval is valid, optionally with a promo code.
 *
 * @param businessId - Business id from the route.
 * @param hallId - Hall id being quoted.
 * @param quoteInterval - UTC interval or `null` while inputs are incomplete.
 * @param promoCode - Optional normalized promo code applied to the quote.
 * @returns TanStack Query result of `QuoteResponse` (disabled for `null` interval).
 * @remarks See {@link http://localhost:3002/docs/features/pricing#frontend | Pricing frontend} and {@link http://localhost:3002/docs/features/promo-codes#frontend | Promo codes frontend}.
 */
export function usePricingQuote(
  businessId: string,
  hallId: string,
  quoteInterval: { readonly startsAt: string; readonly endsAt: string } | null,
  promoCode?: string,
) {
  return useQuery({
    ...pricingQuoteQueryOptions(
      businessId,
      hallId,
      quoteInterval ?? { startsAt: '', endsAt: '' },
      promoCode,
    ),
    enabled: quoteInterval !== null,
  });
}

async function invalidatePricingQueries(
  queryClient: QueryClient,
  businessId: string,
  hallId: string,
): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: pricingRulesQueryKey(businessId, hallId) }),
    queryClient.invalidateQueries({ queryKey: pricingQuotePrefix(businessId, hallId) }),
  ]);
}

/**
 * Mutation hook for `POST /api/businesses/:businessId/halls/:hallId/pricing-rules`.
 *
 * @param businessId - Business id from the route.
 * @param hallId - Hall id from the route.
 * @returns Mutation accepting `CreatePricingRuleInput` and resolving to the created `PricingRule`.
 * @remarks Invalidates the rule list and cached quotes of the hall. See {@link http://localhost:3002/docs/features/pricing#frontend | Pricing frontend}.
 */
export function useCreatePricingRule(businessId: string, hallId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (ruleInput: CreatePricingRuleInput) =>
      apiFetch<PricingRule>(`/api/businesses/${businessId}/halls/${hallId}/pricing-rules`, {
        method: 'POST',
        body: JSON.stringify(createPricingRuleSchema.parse(ruleInput)),
      }),
    onSuccess: () => invalidatePricingQueries(queryClient, businessId, hallId),
  });
}

/**
 * Mutation hook for `PATCH /api/businesses/:businessId/halls/:hallId/pricing-rules/:ruleId`.
 *
 * @param businessId - Business id from the route.
 * @param hallId - Hall id from the route.
 * @returns Mutation accepting `{ ruleId, rulePatch }` and resolving to the updated `PricingRule`.
 * @remarks Invalidates the rule list and cached quotes of the hall. See {@link http://localhost:3002/docs/features/pricing#frontend | Pricing frontend}.
 */
export function useUpdatePricingRule(businessId: string, hallId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (updateInput: { ruleId: string; rulePatch: UpdatePricingRuleInput }) =>
      apiFetch<PricingRule>(
        `/api/businesses/${businessId}/halls/${hallId}/pricing-rules/${updateInput.ruleId}`,
        {
          method: 'PATCH',
          body: JSON.stringify(updatePricingRuleSchema.parse(updateInput.rulePatch)),
        },
      ),
    onSuccess: () => invalidatePricingQueries(queryClient, businessId, hallId),
  });
}

/**
 * Mutation hook for `DELETE /api/businesses/:businessId/halls/:hallId/pricing-rules/:ruleId`.
 *
 * @param businessId - Business id from the route.
 * @param hallId - Hall id from the route.
 * @returns Mutation accepting a rule id and resolving to `void`.
 * @remarks The fallback rule cannot be deleted (`409 PRICING_RULE_CONFLICT`); the UI disables its delete button. See {@link http://localhost:3002/docs/features/pricing#fallback | Fallback pricing rule}.
 */
export function useDeletePricingRule(businessId: string, hallId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (ruleId: string) =>
      apiFetch<void>(`/api/businesses/${businessId}/halls/${hallId}/pricing-rules/${ruleId}`, {
        method: 'DELETE',
      }),
    onSuccess: () => invalidatePricingQueries(queryClient, businessId, hallId),
  });
}
