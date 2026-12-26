import { uuidSchema } from '@booking/contracts';
import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import { DomainError } from '../../../common/errors/domain-error';
import type { RequestWithContext } from '../../../common/http/request-with-context';
import { BusinessesRepository } from '../../businesses/businesses.repository';

/**
 * Tenant guard for routes with a `:businessId` path parameter.
 *
 * @remarks Must run after `AuthGuard` (use `@UseGuards(AuthGuard, BusinessMemberGuard)`). Resolves the
 * membership role through `BusinessesRepository.findMembershipRole` and puts `{ businessId, userId, role }`
 * into `request.tenantScope`. A foreign or malformed business id is reported as `404 BUSINESS_NOT_FOUND`,
 * so existence of other tenants is not revealed. See {@link http://localhost:3002/docs/features/auth#guards | Auth guards} and
 * {@link http://localhost:3002/docs/architecture/multi-tenancy#tenant-scope | Tenant scope}.
 */
@Injectable()
export class BusinessMemberGuard implements CanActivate {
  constructor(private readonly businessesRepository: BusinessesRepository) {}

  /**
   * Resolves the tenant scope for the current member or rejects the request.
   *
   * @param context - NestJS execution context.
   * @returns `true` when the actor is a member of the business from `request.params.businessId`.
   * @throws {DomainError} `UNAUTHORIZED` without an actor, `BUSINESS_NOT_FOUND` for a malformed id or non-member.
   * @remarks See {@link http://localhost:3002/docs/features/auth#guards | Auth guards}.
   */
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<RequestWithContext>();
    const actor = request.actor;
    if (actor === undefined) {
      throw new DomainError('UNAUTHORIZED', 'Authentication required');
    }

    const businessId = request.params.businessId;
    const parsedBusinessId = uuidSchema.safeParse(businessId);
    if (!parsedBusinessId.success) {
      throw new DomainError('BUSINESS_NOT_FOUND', 'Business not found');
    }

    const membershipRole = await this.businessesRepository.findMembershipRole(
      parsedBusinessId.data,
      actor.userId,
    );
    if (membershipRole === undefined) {
      throw new DomainError('BUSINESS_NOT_FOUND', 'Business not found');
    }

    request.tenantScope = {
      businessId: parsedBusinessId.data,
      userId: actor.userId,
      role: membershipRole,
    };
    return true;
  }
}
