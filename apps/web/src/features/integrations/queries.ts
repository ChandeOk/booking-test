import {
  type ApiKey,
  type ApiKeyWithSecret,
  type CreateApiKeyInput,
  type CreateWebhookEndpointInput,
  createApiKeySchema,
  createWebhookEndpointSchema,
  type UpdateWebhookEndpointInput,
  updateWebhookEndpointSchema,
  type WebhookDeliveriesQuery,
  type WebhookDelivery,
  type WebhookEndpoint,
  type WebhookEndpointWithSecret,
} from '@booking/contracts';
import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api-client';
import { businessQueryKey } from '../businesses/api';

/**
 * Prefix key of all integration queries of a business (used for invalidation).
 *
 * @param businessId - Business id from the route.
 * @returns Key prefix `['businesses', 'detail', businessId, 'integrations']`.
 * @remarks See {@link http://localhost:3002/docs/integrations/outgoing-webhooks#frontend | Integrations frontend}.
 */
export function integrationsQueryPrefix(businessId: string) {
  return [...businessQueryKey(businessId), 'integrations'] as const;
}

/**
 * Query key of the webhook endpoint list of a business.
 *
 * @param businessId - Business id from the route.
 * @returns Key `['businesses', 'detail', businessId, 'integrations', 'webhook-endpoints']`.
 * @remarks See {@link http://localhost:3002/docs/integrations/outgoing-webhooks#frontend | Integrations frontend}.
 */
export function webhookEndpointsQueryKey(businessId: string) {
  return [...integrationsQueryPrefix(businessId), 'webhook-endpoints'] as const;
}

/**
 * Query key of the webhook delivery log of a business with optional filters.
 *
 * @param businessId - Business id from the route.
 * @param deliveryFilter - Optional `status` and `eventType` filters.
 * @returns Key including both filters.
 * @remarks See {@link http://localhost:3002/docs/integrations/outgoing-webhooks#frontend | Integrations frontend}.
 */
export function webhookDeliveriesQueryKey(
  businessId: string,
  deliveryFilter: WebhookDeliveriesQuery,
) {
  return [
    ...integrationsQueryPrefix(businessId),
    'webhook-deliveries',
    deliveryFilter.status ?? null,
    deliveryFilter.eventType ?? null,
  ] as const;
}

/**
 * Query key of the API key list of a business.
 *
 * @param businessId - Business id from the route.
 * @returns Key `['businesses', 'detail', businessId, 'integrations', 'api-keys']`.
 * @remarks See {@link http://localhost:3002/docs/integrations/incoming-api#api | Incoming API management}.
 */
export function apiKeysQueryKey(businessId: string) {
  return [...integrationsQueryPrefix(businessId), 'api-keys'] as const;
}

/**
 * Hook that lists webhook endpoints of the business without their secrets.
 *
 * @param businessId - Business id from the route.
 * @returns TanStack Query result of `WebhookEndpoint[]`.
 * @remarks See {@link http://localhost:3002/docs/integrations/outgoing-webhooks#frontend | Integrations frontend}.
 */
export function useWebhookEndpoints(businessId: string) {
  return useQuery(
    queryOptions({
      queryKey: webhookEndpointsQueryKey(businessId),
      queryFn: () => apiFetch<WebhookEndpoint[]>(`/api/businesses/${businessId}/webhook-endpoints`),
    }),
  );
}

/**
 * Hook that loads the webhook delivery log filtered by status and event type; refreshed in the background every 10 seconds.
 *
 * @param businessId - Business id from the route.
 * @param deliveryFilter - Optional `status` and `eventType` filters.
 * @returns TanStack Query result of `WebhookDelivery[]` ordered newest first.
 * @remarks See {@link http://localhost:3002/docs/integrations/outgoing-webhooks#frontend | Integrations frontend}.
 */
export function useWebhookDeliveries(businessId: string, deliveryFilter: WebhookDeliveriesQuery) {
  return useQuery(
    queryOptions({
      queryKey: webhookDeliveriesQueryKey(businessId, deliveryFilter),
      queryFn: () => {
        const searchParams = new URLSearchParams();
        if (deliveryFilter.status !== undefined) {
          searchParams.set('status', deliveryFilter.status);
        }
        if (deliveryFilter.eventType !== undefined) {
          searchParams.set('eventType', deliveryFilter.eventType);
        }
        const querySuffix = searchParams.toString() === '' ? '' : `?${searchParams.toString()}`;
        return apiFetch<WebhookDelivery[]>(
          `/api/businesses/${businessId}/webhook-deliveries${querySuffix}`,
        );
      },
      staleTime: 5_000,
      refetchInterval: 10_000,
    }),
  );
}

/**
 * Hook that lists API keys of the business (metadata only, including revoked keys).
 *
 * @param businessId - Business id from the route.
 * @returns TanStack Query result of `ApiKey[]`.
 * @remarks See {@link http://localhost:3002/docs/integrations/incoming-api#api | Incoming API management}.
 */
export function useApiKeys(businessId: string) {
  return useQuery(
    queryOptions({
      queryKey: apiKeysQueryKey(businessId),
      queryFn: () => apiFetch<ApiKey[]>(`/api/businesses/${businessId}/api-keys`),
    }),
  );
}

/**
 * Mutation hook for `POST /api/businesses/:businessId/webhook-endpoints`.
 *
 * @param businessId - Business id from the route.
 * @returns Mutation accepting `CreateWebhookEndpointInput` and resolving to the created endpoint with its one-time `secret`.
 * @remarks Invalidates the endpoint list on success. See {@link http://localhost:3002/docs/integrations/outgoing-webhooks#frontend | Integrations frontend}.
 */
export function useCreateWebhookEndpoint(businessId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (endpointInput: CreateWebhookEndpointInput) =>
      apiFetch<WebhookEndpointWithSecret>(`/api/businesses/${businessId}/webhook-endpoints`, {
        method: 'POST',
        body: JSON.stringify(createWebhookEndpointSchema.parse(endpointInput)),
      }),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: webhookEndpointsQueryKey(businessId) }),
  });
}

/**
 * Mutation hook for `PATCH /api/businesses/:businessId/webhook-endpoints/:endpointId`.
 *
 * @param businessId - Business id from the route.
 * @returns Mutation accepting `{ endpointId, endpointPatch }` and resolving to the updated `WebhookEndpoint`.
 * @remarks Invalidates the endpoint list on success. See {@link http://localhost:3002/docs/integrations/outgoing-webhooks#frontend | Integrations frontend}.
 */
export function useUpdateWebhookEndpoint(businessId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (updateInput: { endpointId: string; endpointPatch: UpdateWebhookEndpointInput }) =>
      apiFetch<WebhookEndpoint>(
        `/api/businesses/${businessId}/webhook-endpoints/${updateInput.endpointId}`,
        {
          method: 'PATCH',
          body: JSON.stringify(updateWebhookEndpointSchema.parse(updateInput.endpointPatch)),
        },
      ),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: webhookEndpointsQueryKey(businessId) }),
  });
}

/**
 * Mutation hook for `POST /api/businesses/:businessId/webhook-endpoints/:endpointId/rotate-secret`.
 *
 * @param businessId - Business id from the route.
 * @returns Mutation accepting an endpoint id and resolving to the endpoint with the new one-time `secret`.
 * @remarks Invalidates the endpoint list on success. See {@link http://localhost:3002/docs/integrations/outgoing-webhooks#frontend | Integrations frontend}.
 */
export function useRotateWebhookEndpointSecret(businessId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (endpointId: string) =>
      apiFetch<WebhookEndpointWithSecret>(
        `/api/businesses/${businessId}/webhook-endpoints/${endpointId}/rotate-secret`,
        { method: 'POST' },
      ),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: webhookEndpointsQueryKey(businessId) }),
  });
}

/**
 * Mutation hook for `DELETE /api/businesses/:businessId/webhook-endpoints/:endpointId` (soft deactivation).
 *
 * @param businessId - Business id from the route.
 * @returns Mutation accepting an endpoint id and resolving to `void`.
 * @remarks Invalidates the endpoint list on success. See {@link http://localhost:3002/docs/integrations/outgoing-webhooks#frontend | Integrations frontend}.
 */
export function useDeactivateWebhookEndpoint(businessId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (endpointId: string) =>
      apiFetch<void>(`/api/businesses/${businessId}/webhook-endpoints/${endpointId}`, {
        method: 'DELETE',
      }),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: webhookEndpointsQueryKey(businessId) }),
  });
}

/**
 * Mutation hook for `POST /api/businesses/:businessId/webhook-deliveries/:deliveryId/retry`.
 *
 * @param businessId - Business id from the route.
 * @returns Mutation accepting a delivery id and resolving to the reset `WebhookDelivery` (`pending`, `attempts: 0`).
 * @remarks Invalidates all delivery log filters on success, so the row immediately shows the pending state. See {@link http://localhost:3002/docs/integrations/outgoing-webhooks#dead-letter | Dead letter and manual redelivery}.
 */
export function useRetryWebhookDelivery(businessId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (deliveryId: string) =>
      apiFetch<WebhookDelivery>(
        `/api/businesses/${businessId}/webhook-deliveries/${deliveryId}/retry`,
        { method: 'POST' },
      ),
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: [...integrationsQueryPrefix(businessId), 'webhook-deliveries'],
      }),
  });
}

/**
 * Mutation hook for `POST /api/businesses/:businessId/api-keys`.
 *
 * @param businessId - Business id from the route.
 * @returns Mutation accepting `CreateApiKeyInput` and resolving to `{ apiKey, secret }` with the one-time plain key.
 * @remarks Invalidates the API key list on success. See {@link http://localhost:3002/docs/integrations/incoming-api#api | Incoming API management}.
 */
export function useCreateApiKey(businessId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (apiKeyInput: CreateApiKeyInput) =>
      apiFetch<ApiKeyWithSecret>(`/api/businesses/${businessId}/api-keys`, {
        method: 'POST',
        body: JSON.stringify(createApiKeySchema.parse(apiKeyInput)),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: apiKeysQueryKey(businessId) }),
  });
}

/**
 * Mutation hook for `DELETE /api/businesses/:businessId/api-keys/:apiKeyId` (revocation).
 *
 * @param businessId - Business id from the route.
 * @returns Mutation accepting an API key id and resolving to `void`.
 * @remarks Invalidates the API key list on success. See {@link http://localhost:3002/docs/integrations/incoming-api#api | Incoming API management}.
 */
export function useRevokeApiKey(businessId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (apiKeyId: string) =>
      apiFetch<void>(`/api/businesses/${businessId}/api-keys/${apiKeyId}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: apiKeysQueryKey(businessId) }),
  });
}
