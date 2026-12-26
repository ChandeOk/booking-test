import { createDefaultHallSchedule, type HallScheduleDay } from '@booking/contracts';
import { Injectable } from '@nestjs/common';
import { and, asc, eq, sql } from 'drizzle-orm';
import { isUniqueViolation } from '../../common/database/postgres-error';
import { DomainError } from '../../common/errors/domain-error';
import { DatabaseService } from '../../database/database.service';
import {
  type HallRow,
  type HallScheduleRow,
  hallSchedules,
  halls,
  pricingRules,
} from '../../database/schema';

/**
 * Input of {@link HallsRepository.createWithDefaults}.
 *
 * @remarks `baseHourlyRate` is stored as the fallback pricing rule (all days, 00:00–24:00, threshold 0). See {@link http://localhost:3002/docs/features/businesses-and-halls#halls | Halls}.
 */
export interface CreateHallWithDefaultsInput {
  readonly businessId: string;
  readonly name: string;
  readonly description: string | null;
  readonly capacity: number | null;
  readonly baseHourlyRate: number;
}

/**
 * Fields accepted by {@link HallsRepository.updateById}.
 *
 * @remarks Undefined fields are left unchanged. See {@link http://localhost:3002/docs/features/businesses-and-halls#halls | Halls}.
 */
export interface HallPatch {
  readonly name?: string;
  readonly description?: string | null;
  readonly capacity?: number | null;
  readonly sortOrder?: number;
  readonly isActive?: boolean;
}

/**
 * Tenant-scoped repository for halls, their weekly schedules and the fallback pricing rule.
 *
 * @remarks Every hall query is filtered by `business_id` from the resolved tenant scope; schedule queries use a hall
 * that was already resolved inside the tenant. Name uniqueness is enforced case-insensitively (`lower(name)`) and
 * mapped to `HALL_NAME_TAKEN`. See {@link http://localhost:3002/docs/features/businesses-and-halls | Businesses and halls}.
 */
@Injectable()
export class HallsRepository {
  constructor(private readonly databaseService: DatabaseService) {}

  /**
   * Lists all halls of the business, including deactivated ones.
   *
   * @param businessId - Business id from the tenant scope.
   * @returns Hall rows ordered by `sort_order` and name.
   * @remarks See {@link http://localhost:3002/docs/features/businesses-and-halls#halls | Halls}.
   */
  async listByBusiness(businessId: string): Promise<HallRow[]> {
    return this.databaseService.db
      .select()
      .from(halls)
      .where(eq(halls.businessId, businessId))
      .orderBy(asc(halls.sortOrder), asc(halls.name));
  }

  /**
   * Finds a hall of the business by id.
   *
   * @param businessId - Business id from the tenant scope.
   * @param hallId - Hall id.
   * @returns Hall row or `undefined` when the hall does not exist in this business.
   * @remarks Foreign hall ids resolve to `undefined` and are reported as `HALL_NOT_FOUND`. See {@link http://localhost:3002/docs/architecture/multi-tenancy#tenant-scope | Tenant scope}.
   */
  async findById(businessId: string, hallId: string): Promise<HallRow | undefined> {
    const hallRows = await this.databaseService.db
      .select()
      .from(halls)
      .where(and(eq(halls.businessId, businessId), eq(halls.id, hallId)))
      .limit(1);

    return hallRows[0];
  }

  /**
   * Finds a hall by name within the business, ignoring case.
   *
   * @param businessId - Business id from the tenant scope.
   * @param hallName - Candidate hall name.
   * @returns Matching hall row or `undefined` when the name is free.
   * @remarks Backed by the functional unique index `halls_business_lower_name_unique`. See {@link http://localhost:3002/docs/features/businesses-and-halls#halls | Halls}.
   */
  async findByName(businessId: string, hallName: string): Promise<HallRow | undefined> {
    const hallRows = await this.databaseService.db
      .select()
      .from(halls)
      .where(and(eq(halls.businessId, businessId), sql`lower(${halls.name}) = lower(${hallName})`))
      .limit(1);

    return hallRows[0];
  }

  /**
   * Creates a hall together with its default schedule and fallback pricing rule in one transaction.
   *
   * @param hallInput - Business id, hall fields and the base hourly rate in kopecks.
   * @returns Inserted hall row.
   * @throws {DomainError} `HALL_NAME_TAKEN` when a hall with the same name (ignoring case) exists in the business.
   * @remarks New hall gets `sort_order = max + 1`, 7 working days 10:00–22:00 and the fallback pricing rule. See {@link http://localhost:3002/docs/features/businesses-and-halls#halls | Halls} and {@link http://localhost:3002/docs/features/schedule#defaults | Default schedule}.
   */
  async createWithDefaults(hallInput: CreateHallWithDefaultsInput): Promise<HallRow> {
    try {
      return await this.databaseService.db.transaction(async (transaction) => {
        const sortOrderRows = await transaction
          .select({ maxSortOrder: sql<number | null>`max(${halls.sortOrder})` })
          .from(halls)
          .where(eq(halls.businessId, hallInput.businessId));
        const nextSortOrder = Number(sortOrderRows[0]?.maxSortOrder ?? -1) + 1;

        const insertedHalls = await transaction
          .insert(halls)
          .values({
            businessId: hallInput.businessId,
            name: hallInput.name,
            description: hallInput.description,
            capacity: hallInput.capacity,
            sortOrder: nextSortOrder,
          })
          .returning();

        const createdHall = insertedHalls[0];
        if (createdHall === undefined) {
          throw new Error('Failed to create hall');
        }

        const defaultScheduleDays = createDefaultHallSchedule().days;
        await transaction.insert(hallSchedules).values(
          defaultScheduleDays.map((scheduleDay) => ({
            hallId: createdHall.id,
            dayOfWeek: scheduleDay.dayOfWeek,
            isWorking: scheduleDay.isWorking,
            opensAtMinute: scheduleDay.opensAtMinute,
            closesAtMinute: scheduleDay.closesAtMinute,
          })),
        );

        await transaction.insert(pricingRules).values({
          businessId: hallInput.businessId,
          hallId: createdHall.id,
          dayOfWeek: null,
          startsAtMinute: 0,
          endsAtMinute: 1440,
          durationFromMinutes: 0,
          pricePerHour: hallInput.baseHourlyRate,
          isFallback: true,
        });

        return createdHall;
      });
    } catch (error) {
      if (
        isUniqueViolation(error, 'halls_business_lower_name_unique') ||
        isUniqueViolation(error, 'halls_business_name_unique')
      ) {
        throw new DomainError('HALL_NAME_TAKEN', 'Hall name is already taken');
      }
      throw error;
    }
  }

  /**
   * Updates editable fields of a hall inside the tenant.
   *
   * @param businessId - Business id from the tenant scope.
   * @param hallId - Hall id.
   * @param hallPatch - Fields to change; undefined fields are kept.
   * @returns Updated hall row or `undefined` when the hall is missing in this business.
   * @throws {DomainError} `HALL_NAME_TAKEN` when the new name conflicts with another hall (ignoring case).
   * @remarks See {@link http://localhost:3002/docs/features/businesses-and-halls#halls | Halls}.
   */
  async updateById(
    businessId: string,
    hallId: string,
    hallPatch: HallPatch,
  ): Promise<HallRow | undefined> {
    const updateValues: {
      updatedAt: Date;
      name?: string;
      description?: string | null;
      capacity?: number | null;
      sortOrder?: number;
      isActive?: boolean;
    } = { updatedAt: new Date() };
    if (hallPatch.name !== undefined) {
      updateValues.name = hallPatch.name;
    }
    if (hallPatch.description !== undefined) {
      updateValues.description = hallPatch.description;
    }
    if (hallPatch.capacity !== undefined) {
      updateValues.capacity = hallPatch.capacity;
    }
    if (hallPatch.sortOrder !== undefined) {
      updateValues.sortOrder = hallPatch.sortOrder;
    }
    if (hallPatch.isActive !== undefined) {
      updateValues.isActive = hallPatch.isActive;
    }

    try {
      const updatedHalls = await this.databaseService.db
        .update(halls)
        .set(updateValues)
        .where(and(eq(halls.businessId, businessId), eq(halls.id, hallId)))
        .returning();

      return updatedHalls[0];
    } catch (error) {
      if (
        isUniqueViolation(error, 'halls_business_lower_name_unique') ||
        isUniqueViolation(error, 'halls_business_name_unique')
      ) {
        throw new DomainError('HALL_NAME_TAKEN', 'Hall name is already taken');
      }
      throw error;
    }
  }

  /**
   * Reads the weekly schedule rows of a hall ordered by ISO weekday.
   *
   * @param hallId - Hall id already resolved inside the tenant.
   * @returns Schedule rows for days that exist in the database, ordered 1…7.
   * @remarks Missing days are filled with defaults by `HallsService.getSchedule`. See {@link http://localhost:3002/docs/features/schedule | Schedule}.
   */
  async listScheduleDays(hallId: string): Promise<HallScheduleRow[]> {
    return this.databaseService.db
      .select()
      .from(hallSchedules)
      .where(eq(hallSchedules.hallId, hallId))
      .orderBy(asc(hallSchedules.dayOfWeek));
  }

  /**
   * Upserts all given schedule days of a hall in a single transaction.
   *
   * @param hallId - Hall id already resolved inside the tenant.
   * @param scheduleDays - 7 schedule days validated by `assertValidHallSchedule`.
   * @returns Saved schedule rows ordered by ISO weekday.
   * @remarks Conflict target is `(hall_id, day_of_week)`, so the rows keep their ids. See {@link http://localhost:3002/docs/features/schedule#api | Schedule API}.
   */
  async upsertScheduleDays(
    hallId: string,
    scheduleDays: readonly HallScheduleDay[],
  ): Promise<HallScheduleRow[]> {
    const updatedAt = new Date();
    return this.databaseService.db.transaction(async (transaction) => {
      for (const scheduleDay of scheduleDays) {
        await transaction
          .insert(hallSchedules)
          .values({
            hallId,
            dayOfWeek: scheduleDay.dayOfWeek,
            isWorking: scheduleDay.isWorking,
            opensAtMinute: scheduleDay.opensAtMinute,
            closesAtMinute: scheduleDay.closesAtMinute,
            updatedAt,
          })
          .onConflictDoUpdate({
            target: [hallSchedules.hallId, hallSchedules.dayOfWeek],
            set: {
              isWorking: scheduleDay.isWorking,
              opensAtMinute: scheduleDay.opensAtMinute,
              closesAtMinute: scheduleDay.closesAtMinute,
              updatedAt,
            },
          });
      }

      return transaction
        .select()
        .from(hallSchedules)
        .where(eq(hallSchedules.hallId, hallId))
        .orderBy(asc(hallSchedules.dayOfWeek));
    });
  }
}
