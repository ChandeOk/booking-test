import type { Request } from 'express';
import type { TenantScope } from '../tenant/tenant-scope';

/**
 * Express request enriched by `requestContextMiddleware` (and, after stage 3, by auth guards).
 *
 * @remarks `requestId` is assigned for every request; `tenantScope` is set by `BusinessMemberGuard` on tenant routes. See {@link http://localhost:3002/docs/api-reference#request-id | Request id}.
 */
export interface RequestWithContext extends Request {
  requestId?: string;
  tenantScope?: TenantScope;
}
