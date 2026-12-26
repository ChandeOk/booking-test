import {
  type Business,
  type CreateBusinessInput,
  createBusinessSchema,
  type MemberBusiness,
  type SlugAvailabilityQuery,
  type SlugAvailabilityResponse,
  slugAvailabilityQuerySchema,
  type UpdateBusinessInput,
  updateBusinessSchema,
} from '@booking/contracts';
import { Body, Controller, Get, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { CurrentTenant } from '../../common/tenant/current-tenant.decorator';
import type { RequestActor, TenantScope } from '../../common/tenant/tenant-scope';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { AuthGuard } from '../auth/guards/auth.guard';
import { BusinessMemberGuard } from '../auth/guards/business-member.guard';
import { BusinessesService } from './businesses.service';
import { BusinessOwnerGuard } from './guards/business-owner.guard';

/**
 * HTTP endpoints of businesses: creation, own business list, slug availability and tenant settings.
 *
 * @remarks Every route requires a session (`AuthGuard`). Routes with `:businessId` use
 * `BusinessMemberGuard` (`owner` or `admin`); `PATCH /:businessId` additionally requires `owner`.
 * See {@link http://localhost:3002/docs/features/businesses-and-halls#api | Businesses and halls API}.
 */
@Controller('businesses')
export class BusinessesController {
  constructor(private readonly businessesService: BusinessesService) {}

  /**
   * `POST /api/businesses` — creates a business with the current user as `owner`.
   *
   * @param actor - Authenticated user injected by `@CurrentUser()`.
   * @param businessInput - Body validated by `createBusinessSchema`.
   * @returns Created business with `201 Created`.
   * @throws {DomainError} `BUSINESS_SLUG_TAKEN` when the slug is already used.
   * @remarks See {@link http://localhost:3002/docs/features/onboarding | Onboarding}.
   */
  @Post()
  createBusiness(
    @CurrentUser() actor: RequestActor,
    @Body({ schema: createBusinessSchema }) businessInput: CreateBusinessInput,
  ): Promise<Business> {
    return this.businessesService.createBusiness(actor, businessInput);
  }

  /**
   * `GET /api/businesses/mine` — businesses available to the current user.
   *
   * @param actor - Authenticated user injected by `@CurrentUser()`.
   * @returns Array of businesses with the user's role.
   * @remarks Declared before `:businessId` so `mine` is not treated as an id. See {@link http://localhost:3002/docs/features/businesses-and-halls#api | Businesses and halls API}.
   */
  @Get('mine')
  listMyBusinesses(@CurrentUser() actor: RequestActor): Promise<MemberBusiness[]> {
    return this.businessesService.listMyBusinesses(actor);
  }

  /**
   * `GET /api/businesses/slug-available?slug=…&excludeBusinessId=…` — checks slug availability.
   *
   * @param slugQuery - Query validated by `slugAvailabilityQuerySchema`.
   * @returns `{ slug, available }`.
   * @remarks Reserved or malformed slugs are rejected by the schema with `400 VALIDATION_FAILED`. See {@link http://localhost:3002/docs/features/businesses-and-halls#slug | Business slug}.
   */
  @Get('slug-available')
  checkSlugAvailability(
    @Query({ schema: slugAvailabilityQuerySchema }) slugQuery: SlugAvailabilityQuery,
  ): Promise<SlugAvailabilityResponse> {
    return this.businessesService.checkSlugAvailability(
      slugQuery.slug,
      slugQuery.excludeBusinessId,
    );
  }

  /**
   * `GET /api/businesses/:businessId` — business of the current tenant scope.
   *
   * @param tenantScope - Tenant scope resolved by `BusinessMemberGuard`.
   * @returns Business entity.
   * @remarks Members only; foreign ids are reported as `404 BUSINESS_NOT_FOUND`. See {@link http://localhost:3002/docs/features/businesses-and-halls#api | Businesses and halls API}.
   */
  @Get(':businessId')
  @UseGuards(AuthGuard, BusinessMemberGuard)
  getBusiness(@CurrentTenant() tenantScope: TenantScope): Promise<Business> {
    return this.businessesService.getBusiness(tenantScope);
  }

  /**
   * `PATCH /api/businesses/:businessId` — updates name, slug and/or timezone.
   *
   * @param tenantScope - Tenant scope resolved by `BusinessMemberGuard`.
   * @param businessPatch - Body validated by `updateBusinessSchema`.
   * @returns Updated business entity.
   * @throws {DomainError} `FORBIDDEN` for a non-owner member, `BUSINESS_SLUG_TAKEN` for a taken slug.
   * @remarks Owner only: `admin` members receive `403 FORBIDDEN`. See {@link http://localhost:3002/docs/features/businesses-and-halls#roles | Roles}.
   */
  @Patch(':businessId')
  @UseGuards(AuthGuard, BusinessMemberGuard, BusinessOwnerGuard)
  updateBusiness(
    @CurrentTenant() tenantScope: TenantScope,
    @Body({ schema: updateBusinessSchema }) businessPatch: UpdateBusinessInput,
  ): Promise<Business> {
    return this.businessesService.updateBusiness(tenantScope, businessPatch);
  }
}
