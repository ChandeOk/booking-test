import {
  type CreateHallInput,
  createDefaultHallSchedule,
  DEFAULT_BASE_HOURLY_RATE,
  type Hall,
  type HallSchedule,
  type HallScheduleDay,
  type UpdateHallInput,
  uuidSchema,
} from '@booking/contracts';
import { Injectable } from '@nestjs/common';
import { DomainError } from '../../common/errors/domain-error';
import type { TenantScope } from '../../common/tenant/tenant-scope';
import type { HallRow, HallScheduleRow } from '../../database/schema';
import { assertValidHallSchedule } from './domain/schedule';
import { HallsRepository } from './halls.repository';

/**
 * Maps a hall row to the API entity with ISO timestamps.
 *
 * @param hallRow - Row of the `halls` table.
 * @returns Hall entity returned by the admin API.
 * @remarks See {@link http://localhost:3002/docs/features/businesses-and-halls#halls | Halls}.
 */
export function mapHallRow(hallRow: HallRow): Hall {
  return {
    id: hallRow.id,
    businessId: hallRow.businessId,
    name: hallRow.name,
    description: hallRow.description,
    capacity: hallRow.capacity,
    sortOrder: hallRow.sortOrder,
    isActive: hallRow.isActive,
    createdAt: hallRow.createdAt.toISOString(),
    updatedAt: hallRow.updatedAt.toISOString(),
  };
}

/**
 * Converts schedule rows into a complete 7-day schedule, filling missing days with defaults.
 *
 * @param scheduleRows - Schedule rows of a hall.
 * @returns Weekly schedule `{ days }` ordered Monday → Sunday.
 * @remarks Days are ordered by `createDefaultHallSchedule()`; rows override defaults by `dayOfWeek`. See {@link http://localhost:3002/docs/features/schedule#defaults | Default schedule}.
 */
export function mapScheduleRows(scheduleRows: readonly HallScheduleRow[]): HallSchedule {
  const scheduleDayByWeekday = new Map<number, HallScheduleDay>();
  for (const scheduleRow of scheduleRows) {
    scheduleDayByWeekday.set(scheduleRow.dayOfWeek, {
      dayOfWeek: scheduleRow.dayOfWeek,
      isWorking: scheduleRow.isWorking,
      opensAtMinute: scheduleRow.opensAtMinute,
      closesAtMinute: scheduleRow.closesAtMinute,
    });
  }

  return {
    days: createDefaultHallSchedule().days.map(
      (defaultDay) => scheduleDayByWeekday.get(defaultDay.dayOfWeek) ?? defaultDay,
    ),
  };
}

/**
 * Hall use cases: CRUD within the tenant, soft deletion (deactivation) and weekly schedule management.
 *
 * @remarks All methods receive the resolved tenant scope and never accept a business id from the payload. Foreign hall
 * ids are reported as `HALL_NOT_FOUND`. See {@link http://localhost:3002/docs/features/businesses-and-halls | Businesses and halls}.
 */
@Injectable()
export class HallsService {
  constructor(private readonly hallsRepository: HallsRepository) {}

  /**
   * Lists halls of the business, including deactivated ones.
   *
   * @param tenantScope - Tenant scope resolved by `BusinessMemberGuard`.
   * @returns Halls ordered by `sortOrder` and name.
   * @remarks See {@link http://localhost:3002/docs/features/businesses-and-halls#halls | Halls}.
   */
  async listHalls(tenantScope: TenantScope): Promise<Hall[]> {
    const hallRows = await this.hallsRepository.listByBusiness(tenantScope.businessId);
    return hallRows.map(mapHallRow);
  }

  /**
   * Loads a single hall of the business.
   *
   * @param tenantScope - Tenant scope resolved by `BusinessMemberGuard`.
   * @param hallId - Hall id from the route.
   * @returns Hall entity.
   * @throws {DomainError} `HALL_NOT_FOUND` for a malformed or foreign hall id.
   * @remarks See {@link http://localhost:3002/docs/features/businesses-and-halls#halls | Halls}.
   */
  async getHall(tenantScope: TenantScope, hallId: string): Promise<Hall> {
    const hallRow = await this.findHallRow(tenantScope, hallId);
    return mapHallRow(hallRow);
  }

  /**
   * Creates a hall with the default schedule (10:00–22:00, all days) and the base pricing rule.
   *
   * @param tenantScope - Tenant scope resolved by `BusinessMemberGuard`.
   * @param hallInput - Validated `{ name, description?, capacity?, baseHourlyRate? }` body.
   * @returns Created hall entity.
   * @throws {DomainError} `HALL_NAME_TAKEN` when a hall with the same name (ignoring case) exists in the business.
   * @remarks `baseHourlyRate` defaults to `DEFAULT_BASE_HOURLY_RATE` (1500 ₽/hour in kopecks). See {@link http://localhost:3002/docs/features/businesses-and-halls#halls | Halls}.
   */
  async createHall(tenantScope: TenantScope, hallInput: CreateHallInput): Promise<Hall> {
    const duplicateHall = await this.hallsRepository.findByName(
      tenantScope.businessId,
      hallInput.name,
    );
    if (duplicateHall !== undefined) {
      throw new DomainError('HALL_NAME_TAKEN', 'Hall name is already taken');
    }

    const createdHall = await this.hallsRepository.createWithDefaults({
      businessId: tenantScope.businessId,
      name: hallInput.name,
      description: hallInput.description ?? null,
      capacity: hallInput.capacity ?? null,
      baseHourlyRate: hallInput.baseHourlyRate ?? DEFAULT_BASE_HOURLY_RATE,
    });
    return mapHallRow(createdHall);
  }

  /**
   * Updates a hall: name, description, capacity, sort order or active flag.
   *
   * @param tenantScope - Tenant scope resolved by `BusinessMemberGuard`.
   * @param hallId - Hall id from the route.
   * @param hallPatch - Validated patch body; omitted fields stay unchanged.
   * @returns Updated hall entity.
   * @throws {DomainError} `HALL_NOT_FOUND` for a malformed or foreign hall id, `HALL_NAME_TAKEN` for a conflicting name.
   * @remarks Reactivation uses `{ isActive: true }`. See {@link http://localhost:3002/docs/features/businesses-and-halls#halls | Halls}.
   */
  async updateHall(
    tenantScope: TenantScope,
    hallId: string,
    hallPatch: UpdateHallInput,
  ): Promise<Hall> {
    const existingHall = await this.findHallRow(tenantScope, hallId);

    if (
      hallPatch.name !== undefined &&
      hallPatch.name.toLowerCase() !== existingHall.name.toLowerCase()
    ) {
      const duplicateHall = await this.hallsRepository.findByName(
        tenantScope.businessId,
        hallPatch.name,
      );
      if (duplicateHall !== undefined && duplicateHall.id !== existingHall.id) {
        throw new DomainError('HALL_NAME_TAKEN', 'Hall name is already taken');
      }
    }

    if (
      hallPatch.name === undefined &&
      hallPatch.description === undefined &&
      hallPatch.capacity === undefined &&
      hallPatch.sortOrder === undefined &&
      hallPatch.isActive === undefined
    ) {
      return mapHallRow(existingHall);
    }

    const updatedHall = await this.hallsRepository.updateById(
      tenantScope.businessId,
      existingHall.id,
      hallPatch,
    );
    if (updatedHall === undefined) {
      throw new DomainError('HALL_NOT_FOUND', 'Hall not found');
    }
    return mapHallRow(updatedHall);
  }

  /**
   * Soft-deletes a hall by setting `is_active = false`; idempotent for an already inactive hall.
   *
   * @param tenantScope - Tenant scope resolved by `BusinessMemberGuard`.
   * @param hallId - Hall id from the route.
   * @throws {DomainError} `HALL_NOT_FOUND` for a malformed or foreign hall id.
   * @remarks Bookings and schedules are kept; the hall can be restored with `PATCH { isActive: true }`. See {@link http://localhost:3002/docs/features/businesses-and-halls#halls | Halls}.
   */
  async deactivateHall(tenantScope: TenantScope, hallId: string): Promise<void> {
    const existingHall = await this.findHallRow(tenantScope, hallId);
    if (!existingHall.isActive) {
      return;
    }
    const updatedHall = await this.hallsRepository.updateById(
      tenantScope.businessId,
      existingHall.id,
      { isActive: false },
    );
    if (updatedHall === undefined) {
      throw new DomainError('HALL_NOT_FOUND', 'Hall not found');
    }
  }

  /**
   * Returns the weekly schedule of a hall (7 days, missing days filled with defaults).
   *
   * @param tenantScope - Tenant scope resolved by `BusinessMemberGuard`.
   * @param hallId - Hall id from the route.
   * @returns Schedule `{ days }` ordered Monday → Sunday.
   * @throws {DomainError} `HALL_NOT_FOUND` for a malformed or foreign hall id.
   * @remarks See {@link http://localhost:3002/docs/features/schedule#api | Schedule API}.
   */
  async getSchedule(tenantScope: TenantScope, hallId: string): Promise<HallSchedule> {
    const existingHall = await this.findHallRow(tenantScope, hallId);
    const scheduleRows = await this.hallsRepository.listScheduleDays(existingHall.id);
    return mapScheduleRows(scheduleRows);
  }

  /**
   * Replaces the full weekly schedule of a hall (7 days).
   *
   * @param tenantScope - Tenant scope resolved by `BusinessMemberGuard`.
   * @param hallId - Hall id from the route.
   * @param hallSchedule - Validated schedule `{ days }` of `hallScheduleSchema`.
   * @returns Saved schedule ordered Monday → Sunday.
   * @throws {DomainError} `HALL_NOT_FOUND` for a malformed or foreign hall id, `SCHEDULE_INVALID` when domain validation fails.
   * @remarks Validation is repeated by `assertValidHallSchedule` after the request pipe as defense in depth. See {@link http://localhost:3002/docs/features/schedule#validation | Schedule validation}.
   */
  async replaceSchedule(
    tenantScope: TenantScope,
    hallId: string,
    hallSchedule: HallSchedule,
  ): Promise<HallSchedule> {
    const existingHall = await this.findHallRow(tenantScope, hallId);
    assertValidHallSchedule(hallSchedule);
    const scheduleRows = await this.hallsRepository.upsertScheduleDays(
      existingHall.id,
      hallSchedule.days,
    );
    return mapScheduleRows(scheduleRows);
  }

  private async findHallRow(tenantScope: TenantScope, hallId: string): Promise<HallRow> {
    const parsedHallId = uuidSchema.safeParse(hallId);
    if (!parsedHallId.success) {
      throw new DomainError('HALL_NOT_FOUND', 'Hall not found');
    }
    const hallRow = await this.hallsRepository.findById(tenantScope.businessId, parsedHallId.data);
    if (hallRow === undefined) {
      throw new DomainError('HALL_NOT_FOUND', 'Hall not found');
    }
    return hallRow;
  }
}
