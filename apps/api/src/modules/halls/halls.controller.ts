import {
  type CreateHallInput,
  createHallSchema,
  type Hall,
  type HallSchedule,
  hallScheduleSchema,
  type UpdateHallInput,
  updateHallSchema,
} from '@booking/contracts';
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { CurrentTenant } from '../../common/tenant/current-tenant.decorator';
import type { TenantScope } from '../../common/tenant/tenant-scope';
import { AuthGuard } from '../auth/guards/auth.guard';
import { BusinessMemberGuard } from '../auth/guards/business-member.guard';
import { HallsService } from './halls.service';

/**
 * HTTP endpoints of halls and hall schedules under `/api/businesses/:businessId/halls`.
 *
 * @remarks Every route requires a session and business membership (`AuthGuard` + `BusinessMemberGuard`); both `owner` and
 * `admin` members manage halls and schedules. Foreign ids are reported as `404 HALL_NOT_FOUND` / `404 BUSINESS_NOT_FOUND`.
 * See {@link http://localhost:3002/docs/features/businesses-and-halls#api | Businesses and halls API}.
 */
@Controller('businesses/:businessId/halls')
@UseGuards(AuthGuard, BusinessMemberGuard)
export class HallsController {
  constructor(private readonly hallsService: HallsService) {}

  /**
   * `GET /api/businesses/:businessId/halls` — lists halls of the business.
   *
   * @param tenantScope - Tenant scope resolved by `BusinessMemberGuard`.
   * @returns Halls ordered by `sortOrder` and name, including inactive ones.
   * @remarks See {@link http://localhost:3002/docs/features/businesses-and-halls#halls | Halls}.
   */
  @Get()
  listHalls(@CurrentTenant() tenantScope: TenantScope): Promise<Hall[]> {
    return this.hallsService.listHalls(tenantScope);
  }

  /**
   * `POST /api/businesses/:businessId/halls` — creates a hall with defaults.
   *
   * @param tenantScope - Tenant scope resolved by `BusinessMemberGuard`.
   * @param hallInput - Body validated by `createHallSchema`.
   * @returns Created hall with `201 Created`.
   * @throws {DomainError} `HALL_NAME_TAKEN` when the name is already used in the business.
   * @remarks Creates the default schedule and fallback pricing rule in the same transaction. See {@link http://localhost:3002/docs/features/businesses-and-halls#halls | Halls}.
   */
  @Post()
  createHall(
    @CurrentTenant() tenantScope: TenantScope,
    @Body({ schema: createHallSchema }) hallInput: CreateHallInput,
  ): Promise<Hall> {
    return this.hallsService.createHall(tenantScope, hallInput);
  }

  /**
   * `GET /api/businesses/:businessId/halls/:hallId` — single hall.
   *
   * @param tenantScope - Tenant scope resolved by `BusinessMemberGuard`.
   * @param hallId - Hall id.
   * @returns Hall entity.
   * @throws {DomainError} `HALL_NOT_FOUND` for a malformed or foreign hall id.
   * @remarks See {@link http://localhost:3002/docs/features/businesses-and-halls#halls | Halls}.
   */
  @Get(':hallId')
  getHall(
    @CurrentTenant() tenantScope: TenantScope,
    @Param('hallId') hallId: string,
  ): Promise<Hall> {
    return this.hallsService.getHall(tenantScope, hallId);
  }

  /**
   * `PATCH /api/businesses/:businessId/halls/:hallId` — updates hall fields or reactivates it.
   *
   * @param tenantScope - Tenant scope resolved by `BusinessMemberGuard`.
   * @param hallId - Hall id.
   * @param hallPatch - Body validated by `updateHallSchema`.
   * @returns Updated hall entity.
   * @throws {DomainError} `HALL_NOT_FOUND` for a foreign hall, `HALL_NAME_TAKEN` for a conflicting name.
   * @remarks See {@link http://localhost:3002/docs/features/businesses-and-halls#halls | Halls}.
   */
  @Patch(':hallId')
  updateHall(
    @CurrentTenant() tenantScope: TenantScope,
    @Param('hallId') hallId: string,
    @Body({ schema: updateHallSchema }) hallPatch: UpdateHallInput,
  ): Promise<Hall> {
    return this.hallsService.updateHall(tenantScope, hallId, hallPatch);
  }

  /**
   * `DELETE /api/businesses/:businessId/halls/:hallId` — soft-deletes a hall (`is_active = false`).
   *
   * @param tenantScope - Tenant scope resolved by `BusinessMemberGuard`.
   * @param hallId - Hall id.
   * @remarks Returns `204 No Content`; repeat calls are idempotent. See {@link http://localhost:3002/docs/features/businesses-and-halls#halls | Halls}.
   */
  @Delete(':hallId')
  @HttpCode(HttpStatus.NO_CONTENT)
  async deactivateHall(
    @CurrentTenant() tenantScope: TenantScope,
    @Param('hallId') hallId: string,
  ): Promise<void> {
    await this.hallsService.deactivateHall(tenantScope, hallId);
  }

  /**
   * `GET /api/businesses/:businessId/halls/:hallId/schedule` — weekly schedule of the hall.
   *
   * @param tenantScope - Tenant scope resolved by `BusinessMemberGuard`.
   * @param hallId - Hall id.
   * @returns Schedule `{ days }` of 7 days (`hallScheduleSchema`).
   * @throws {DomainError} `HALL_NOT_FOUND` for a malformed or foreign hall id.
   * @remarks See {@link http://localhost:3002/docs/features/schedule#api | Schedule API}.
   */
  @Get(':hallId/schedule')
  getSchedule(
    @CurrentTenant() tenantScope: TenantScope,
    @Param('hallId') hallId: string,
  ): Promise<HallSchedule> {
    return this.hallsService.getSchedule(tenantScope, hallId);
  }

  /**
   * `PUT /api/businesses/:businessId/halls/:hallId/schedule` — replaces the whole weekly schedule.
   *
   * @param tenantScope - Tenant scope resolved by `BusinessMemberGuard`.
   * @param hallId - Hall id.
   * @param hallSchedule - Body validated by `hallScheduleSchema` (7 distinct days).
   * @returns Saved schedule `{ days }`.
   * @throws {DomainError} `VALIDATION_FAILED` for schema issues, `SCHEDULE_INVALID` for domain issues, `HALL_NOT_FOUND` for a foreign hall.
   * @remarks See {@link http://localhost:3002/docs/features/schedule#api | Schedule API}.
   */
  @Put(':hallId/schedule')
  replaceSchedule(
    @CurrentTenant() tenantScope: TenantScope,
    @Param('hallId') hallId: string,
    @Body({ schema: hallScheduleSchema }) hallSchedule: HallSchedule,
  ): Promise<HallSchedule> {
    return this.hallsService.replaceSchedule(tenantScope, hallId, hallSchedule);
  }
}
