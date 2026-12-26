import type { BusinessMemberRole, BusinessMembership } from '@booking/contracts';
import { Injectable } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { isUniqueViolation } from '../../common/database/postgres-error';
import { DomainError } from '../../common/errors/domain-error';
import { DatabaseService } from '../../database/database.service';
import { type BusinessRow, businesses, businessMembers } from '../../database/schema';

/**
 * Business row joined with the current user's membership role (`GET /api/businesses/mine`).
 *
 * @remarks See {@link http://localhost:3002/docs/features/businesses-and-halls#api | Businesses and halls API}.
 */
export interface MemberBusinessRow {
  readonly id: string;
  readonly name: string;
  readonly slug: string;
  readonly timezone: string;
  readonly createdAt: Date;
  readonly updatedAt: Date;
  readonly role: BusinessMemberRole;
}

/**
 * Fields accepted by {@link BusinessesRepository.updateById}.
 *
 * @remarks Undefined fields are left unchanged. See {@link http://localhost:3002/docs/features/businesses-and-halls#api | Businesses and halls API}.
 */
export interface BusinessPatch {
  readonly name?: string;
  readonly slug?: string;
  readonly timezone?: string;
}

/**
 * Read and write repository for businesses and their memberships.
 *
 * @remarks Every tenant-scoped lookup is filtered by `business_id` (and `user_id` for memberships), so callers
 * can never read another tenant's rows. Uniqueness races on slug are mapped to `BUSINESS_SLUG_TAKEN`. See
 * {@link http://localhost:3002/docs/architecture/multi-tenancy#tenant-scope | Tenant scope}.
 */
@Injectable()
export class BusinessesRepository {
  constructor(private readonly databaseService: DatabaseService) {}

  /**
   * Resolves the membership role of the user in the business.
   *
   * @param businessId - Business id from the route parameter.
   * @param userId - Authenticated user id.
   * @returns Membership role (`owner` or `admin`) or `undefined` when the user is not a member.
   * @remarks Used by `BusinessMemberGuard` to build the tenant scope. See {@link http://localhost:3002/docs/architecture/multi-tenancy#tenant-scope | Tenant scope}.
   */
  async findMembershipRole(
    businessId: string,
    userId: string,
  ): Promise<BusinessMemberRole | undefined> {
    const membershipRows = await this.databaseService.db
      .select({ role: businessMembers.role })
      .from(businessMembers)
      .where(and(eq(businessMembers.businessId, businessId), eq(businessMembers.userId, userId)))
      .limit(1);

    return membershipRows[0]?.role;
  }

  /**
   * Finds a business by id.
   *
   * @param businessId - Business id.
   * @returns Business row or `undefined` when it does not exist.
   * @remarks See {@link http://localhost:3002/docs/features/businesses-and-halls#api | Businesses and halls API}.
   */
  async findById(businessId: string): Promise<BusinessRow | undefined> {
    const businessRows = await this.databaseService.db
      .select()
      .from(businesses)
      .where(eq(businesses.id, businessId))
      .limit(1);

    return businessRows[0];
  }

  /**
   * Finds a business by its public slug.
   *
   * @param slug - Normalized slug (`lowercase latin`, digits, hyphens).
   * @returns Business row or `undefined` when the slug is free.
   * @remarks Used for availability checks and duplicate detection before insert/update. See {@link http://localhost:3002/docs/features/businesses-and-halls#slug | Business slug}.
   */
  async findBySlug(slug: string): Promise<BusinessRow | undefined> {
    const businessRows = await this.databaseService.db
      .select()
      .from(businesses)
      .where(eq(businesses.slug, slug))
      .limit(1);

    return businessRows[0];
  }

  /**
   * Lists all business memberships of a user (auth `me`/`verify` and the business switcher).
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

  /**
   * Lists full business rows with the user's role (`GET /api/businesses/mine`).
   *
   * @param userId - Authenticated user id.
   * @returns Businesses the user belongs to, ordered by business name.
   * @remarks Results are filtered by `business_members.user_id`. See {@link http://localhost:3002/docs/features/businesses-and-halls#api | Businesses and halls API}.
   */
  async listMemberBusinesses(userId: string): Promise<MemberBusinessRow[]> {
    return this.databaseService.db
      .select({
        id: businesses.id,
        name: businesses.name,
        slug: businesses.slug,
        timezone: businesses.timezone,
        createdAt: businesses.createdAt,
        updatedAt: businesses.updatedAt,
        role: businessMembers.role,
      })
      .from(businessMembers)
      .innerJoin(businesses, eq(businesses.id, businessMembers.businessId))
      .where(eq(businessMembers.userId, userId))
      .orderBy(businesses.name);
  }

  /**
   * Creates a business and the `owner` membership of its creator in a single transaction.
   *
   * @param businessInput - Business name, unique slug, IANA timezone and owner user id.
   * @returns Inserted business row.
   * @throws {DomainError} `BUSINESS_SLUG_TAKEN` when the slug or its unique constraint is already used.
   * @remarks See {@link http://localhost:3002/docs/features/businesses-and-halls#api | Businesses and halls API}.
   */
  async createWithOwner(businessInput: {
    name: string;
    slug: string;
    timezone: string;
    ownerUserId: string;
  }): Promise<BusinessRow> {
    try {
      return await this.databaseService.db.transaction(async (transaction) => {
        const insertedBusinesses = await transaction
          .insert(businesses)
          .values({
            name: businessInput.name,
            slug: businessInput.slug,
            timezone: businessInput.timezone,
            ownerUserId: businessInput.ownerUserId,
          })
          .returning();

        const createdBusiness = insertedBusinesses[0];
        if (createdBusiness === undefined) {
          throw new Error('Failed to create business');
        }

        await transaction.insert(businessMembers).values({
          businessId: createdBusiness.id,
          userId: businessInput.ownerUserId,
          role: 'owner',
        });

        return createdBusiness;
      });
    } catch (error) {
      if (isUniqueViolation(error, 'businesses_slug_unique')) {
        throw new DomainError('BUSINESS_SLUG_TAKEN', 'Business slug is already taken');
      }
      throw error;
    }
  }

  /**
   * Updates editable fields of a business.
   *
   * @param businessId - Business id from the tenant scope.
   * @param businessPatch - Name, slug and/or timezone to change; undefined fields are kept.
   * @returns Updated business row or `undefined` when the business no longer exists.
   * @throws {DomainError} `BUSINESS_SLUG_TAKEN` when the new slug conflicts with another business.
   * @remarks See {@link http://localhost:3002/docs/features/businesses-and-halls#api | Businesses and halls API}.
   */
  async updateById(
    businessId: string,
    businessPatch: BusinessPatch,
  ): Promise<BusinessRow | undefined> {
    const updateValues: {
      updatedAt: Date;
      name?: string;
      slug?: string;
      timezone?: string;
    } = { updatedAt: new Date() };
    if (businessPatch.name !== undefined) {
      updateValues.name = businessPatch.name;
    }
    if (businessPatch.slug !== undefined) {
      updateValues.slug = businessPatch.slug;
    }
    if (businessPatch.timezone !== undefined) {
      updateValues.timezone = businessPatch.timezone;
    }

    try {
      const updatedBusinesses = await this.databaseService.db
        .update(businesses)
        .set(updateValues)
        .where(eq(businesses.id, businessId))
        .returning();

      return updatedBusinesses[0];
    } catch (error) {
      if (isUniqueViolation(error, 'businesses_slug_unique')) {
        throw new DomainError('BUSINESS_SLUG_TAKEN', 'Business slug is already taken');
      }
      throw error;
    }
  }
}
