import type { Request } from 'express';
import type { IntegrationActor, RequestActor, TenantScope } from '../tenant/tenant-scope';

/**
 * Express request enriched by `requestContextMiddleware` and auth guards.
 *
 * @remarks `requestId` is assigned for every request; `actor` is set by the global `AuthGuard`; `tenantScope` is set by `BusinessMemberGuard` on tenant routes; `integrationActor` is set by `ApiKeyGuard` on incoming integration routes. See {@link http://localhost:3002/docs/api-reference#request-id | Request id} and {@link http://localhost:3002/docs/features/auth#guards | Auth guards}.
 */
export interface RequestWithContext extends Request {
  requestId?: string;
  actor?: RequestActor;
  tenantScope?: TenantScope;
  integrationActor?: IntegrationActor;
}
