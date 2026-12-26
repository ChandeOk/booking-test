import type { BusinessMembership } from '@booking/contracts';
import { Injectable } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { DatabaseService } from '../../database/database.service';
import { businesses, businessMembers } from '../../database/schema';

/**
 * Tenant-scoped read repository for businesses and memberships.
 *
 * @remarks Every lookup is filtered by `business_id` (and `user_id` for memberships), so callers can never
 * read another tenant's rows. Write operations are added in stage 4. See {@link http://localhost:3002/docs/architecture/multi-tenancy#tenant-scope | Tenant scope}.
 */
@Injectable()
export class BusinessesRepository {
  constructor(private readonly databaseService: DatabaseService) {}

  /**
   * Checks whether the user is a member of the business.
   *
   * @param businessId - Business id from the resolved tenant scope or route parameter.
   * @param userId - Authenticated user id.
   * @returns `true` when a `business_members` row exists for the pair.
   * @remarks Used by `BusinessMemberGuard` in stage 3. See {@link http://localhost:3002/docs/architecture/multi-tenancy#tenant-scope | Tenant scope}.
   */
  async isMember(businessId: string, userId: string): Promise<boolean> {
    const membershipRows = await this.databaseService.db
      .select({ id: businessMembers.id })
      .from(businessMembers)
      .where(and(eq(businessMembers.businessId, businessId), eq(businessMembers.userId, userId)))
      .limit(1);

    return membershipRows.length > 0;
  }

  /**
   * Lists all business memberships of a user (business switcher and auth `me`).
   *
   * @param userId - Authenticated user id.
   * @returns Memberships with business names, ordered by business name.
   * @remarks Results are filtered by `user_id`. See {@link http://localhost:3002/docs/architecture/multi-tenancy#tenant-scope | Tenant scope}.
   */
  async listMembershipsForUser(userId: string): Promise<BusinessMembership[]> {
    const membershipRows = await this.databaseService.db
      .select({
        businessId: businesses.id,
        businessName: businesses.name,
        role: businessMembers.role,
      })
      .from(businessMembers)
      .innerJoin(businesses, eq(businesses.id, businessMembers.businessId))
      .where(eq(businessMembers.userId, userId))
      .orderBy(businesses.name);

    return membershipRows;
  }
}
