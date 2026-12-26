import type {
  Business,
  CreateBusinessInput,
  MemberBusiness,
  SlugAvailabilityResponse,
  UpdateBusinessInput,
} from '@booking/contracts';
import { Injectable } from '@nestjs/common';
import { DomainError } from '../../common/errors/domain-error';
import type { RequestActor, TenantScope } from '../../common/tenant/tenant-scope';
import type { BusinessRow } from '../../database/schema';
import { BusinessesRepository, type MemberBusinessRow } from './businesses.repository';

/**
 * Maps a business row to the API entity with ISO timestamps.
 *
 * @param businessRow - Row of the `businesses` table.
 * @returns Business entity returned by the admin API.
 * @remarks See {@link http://localhost:3002/docs/features/businesses-and-halls#api | Businesses and halls API}.
 */
export function mapBusinessRow(
  businessRow: Pick<BusinessRow, 'id' | 'name' | 'slug' | 'timezone' | 'createdAt' | 'updatedAt'>,
): Business {
  return {
    id: businessRow.id,
    name: businessRow.name,
    slug: businessRow.slug,
    timezone: businessRow.timezone,
    createdAt: businessRow.createdAt.toISOString(),
    updatedAt: businessRow.updatedAt.toISOString(),
  };
}

/**
 * Maps a business row with the membership role to the `/mine` entity.
 *
 * @param memberBusinessRow - Joined business and membership row.
 * @returns Business entity with the role of the current user.
 * @remarks See {@link http://localhost:3002/docs/features/businesses-and-halls#api | Businesses and halls API}.
 */
export function mapMemberBusinessRow(memberBusinessRow: MemberBusinessRow): MemberBusiness {
  return {
    ...mapBusinessRow(memberBusinessRow),
    role: memberBusinessRow.role,
  };
}

/**
 * Business use cases: creation with an owner membership, listing user businesses, settings and slug availability.
 *
 * @remarks Owner-only access to `PATCH /api/businesses/:businessId` is enforced by `BusinessOwnerGuard`. See
 * {@link http://localhost:3002/docs/features/businesses-and-halls | Businesses and halls}.
 */
@Injectable()
export class BusinessesService {
  constructor(private readonly businessesRepository: BusinessesRepository) {}

  /**
   * Creates a business and the creator's `owner` membership in one transaction.
   *
   * @param actor - Authenticated user who becomes the owner.
   * @param businessInput - Validated `{ name, slug, timezone }` body.
   * @returns Created business entity.
   * @throws {DomainError} `BUSINESS_SLUG_TAKEN` when the slug is already used.
   * @remarks The slug is checked before the insert and protected by the unique index against races. See {@link http://localhost:3002/docs/features/businesses-and-halls#api | Businesses and halls API}.
   */
  async createBusiness(actor: RequestActor, businessInput: CreateBusinessInput): Promise<Business> {
    const existingBusiness = await this.businessesRepository.findBySlug(businessInput.slug);
    if (existingBusiness !== undefined) {
      throw new DomainError('BUSINESS_SLUG_TAKEN', 'Business slug is already taken');
    }

    const createdBusiness = await this.businessesRepository.createWithOwner({
      name: businessInput.name,
      slug: businessInput.slug,
      timezone: businessInput.timezone,
      ownerUserId: actor.userId,
    });
    return mapBusinessRow(createdBusiness);
  }

  /**
   * Lists businesses available to the current user for the switcher and the admin overview.
   *
   * @param actor - Authenticated user.
   * @returns Businesses with the user's role, ordered by name.
   * @remarks See {@link http://localhost:3002/docs/features/businesses-and-halls#api | Businesses and halls API}.
   */
  async listMyBusinesses(actor: RequestActor): Promise<MemberBusiness[]> {
    const memberBusinessRows = await this.businessesRepository.listMemberBusinesses(actor.userId);
    return memberBusinessRows.map(mapMemberBusinessRow);
  }

  /**
   * Loads the business of the current tenant scope.
   *
   * @param tenantScope - Tenant scope resolved by `BusinessMemberGuard`.
   * @returns Business entity.
   * @throws {DomainError} `BUSINESS_NOT_FOUND` when the business was removed after the guard check.
   * @remarks See {@link http://localhost:3002/docs/features/businesses-and-halls#api | Businesses and halls API}.
   */
  async getBusiness(tenantScope: TenantScope): Promise<Business> {
    const businessRow = await this.findBusinessRow(tenantScope.businessId);
    return mapBusinessRow(businessRow);
  }

  /**
   * Updates the name, slug and/or timezone of the business; owner access is checked by `BusinessOwnerGuard`.
   *
   * @param tenantScope - Tenant scope resolved by `BusinessMemberGuard` (role `owner`).
   * @param businessPatch - Validated patch body; omitted fields stay unchanged.
   * @returns Updated business entity.
   * @throws {DomainError} `BUSINESS_NOT_FOUND` when the business is missing, `BUSINESS_SLUG_TAKEN` when another business owns the new slug.
   * @remarks Changing the slug keeps the business but changes its public booking link. See {@link http://localhost:3002/docs/features/businesses-and-halls#slug | Business slug}.
   */
  async updateBusiness(
    tenantScope: TenantScope,
    businessPatch: UpdateBusinessInput,
  ): Promise<Business> {
    const existingBusiness = await this.findBusinessRow(tenantScope.businessId);
    const nextSlug =
      businessPatch.slug !== undefined && businessPatch.slug !== existingBusiness.slug
        ? businessPatch.slug
        : undefined;

    if (nextSlug !== undefined) {
      const slugOwner = await this.businessesRepository.findBySlug(nextSlug);
      if (slugOwner !== undefined && slugOwner.id !== tenantScope.businessId) {
        throw new DomainError('BUSINESS_SLUG_TAKEN', 'Business slug is already taken');
      }
    }

    if (
      businessPatch.name === undefined &&
      nextSlug === undefined &&
      businessPatch.timezone === undefined
    ) {
      return mapBusinessRow(existingBusiness);
    }

    const updatedBusiness = await this.businessesRepository.updateById(tenantScope.businessId, {
      name: businessPatch.name,
      slug: nextSlug,
      timezone: businessPatch.timezone,
    });
    if (updatedBusiness === undefined) {
      throw new DomainError('BUSINESS_NOT_FOUND', 'Business not found');
    }
    return mapBusinessRow(updatedBusiness);
  }

  /**
   * Checks whether a slug can be assigned to a business.
   *
   * @param slug - Normalized slug validated by `businessSlugSchema` (format and reserved words already checked).
   * @param excludeBusinessId - Business whose own current slug should be treated as available (settings form).
   * @returns `{ slug, available }`; `available` is `false` when another business owns the slug.
   * @remarks See {@link http://localhost:3002/docs/features/businesses-and-halls#slug | Business slug}.
   */
  async checkSlugAvailability(
    slug: string,
    excludeBusinessId?: string,
  ): Promise<SlugAvailabilityResponse> {
    const existingBusiness = await this.businessesRepository.findBySlug(slug);
    const isAvailable = existingBusiness === undefined || existingBusiness.id === excludeBusinessId;
    return { slug, available: isAvailable };
  }

  private async findBusinessRow(businessId: string): Promise<BusinessRow> {
    const businessRow = await this.businessesRepository.findById(businessId);
    if (businessRow === undefined) {
      throw new DomainError('BUSINESS_NOT_FOUND', 'Business not found');
    }
    return businessRow;
  }
}
