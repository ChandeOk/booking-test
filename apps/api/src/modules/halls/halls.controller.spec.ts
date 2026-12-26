import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import {
  type BusinessMemberRole,
  createDefaultHallSchedule,
  type HallSchedule,
  type HallScheduleDay,
} from '@booking/contracts';
import { type INestApplication, StandardSchemaValidationPipe } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ApiExceptionFilter } from '../../common/errors/api-exception.filter';
import { DomainError } from '../../common/errors/domain-error';
import { requestContextMiddleware } from '../../common/http/request-context.middleware';
import { createValidationExceptionFactory } from '../../common/validation/validation-exception.factory';
import type { HallRow, HallScheduleRow } from '../../database/schema';
import { AuthGuard } from '../auth/guards/auth.guard';
import { BusinessMemberGuard } from '../auth/guards/business-member.guard';
import { SessionService } from '../auth/session.service';
import { BusinessesRepository } from '../businesses/businesses.repository';
import { HallsController } from './halls.controller';
import type { CreateHallWithDefaultsInput, HallPatch } from './halls.repository';
import { HallsRepository } from './halls.repository';
import { HallsService } from './halls.service';

const testSessionSecret = 'test-session-secret-with-32-characters!!';

interface StoredPricingRule {
  readonly businessId: string;
  readonly hallId: string;
  readonly dayOfWeek: number | null;
  readonly startsAtMinute: number;
  readonly endsAtMinute: number;
  readonly durationFromMinutes: number;
  readonly pricePerHour: number;
  readonly isFallback: boolean;
}

class InMemoryBusinessMemberships {
  readonly memberships: { businessId: string; userId: string; role: BusinessMemberRole }[] = [];

  addMember(businessId: string, userId: string, role: BusinessMemberRole): void {
    this.memberships.push({ businessId, userId, role });
  }

  async findMembershipRole(
    businessId: string,
    userId: string,
  ): Promise<BusinessMemberRole | undefined> {
    return this.memberships.find(
      (membership) => membership.businessId === businessId && membership.userId === userId,
    )?.role;
  }
}

class InMemoryHallsRepository {
  readonly halls: HallRow[] = [];
  readonly schedules: HallScheduleRow[] = [];
  readonly pricingRules: StoredPricingRule[] = [];

  seedHall(hallInput: {
    businessId: string;
    name: string;
    isActive?: boolean;
    sortOrder?: number;
  }): HallRow {
    const now = new Date();
    const hallRow: HallRow = {
      id: randomUUID(),
      businessId: hallInput.businessId,
      name: hallInput.name,
      description: null,
      capacity: null,
      sortOrder: hallInput.sortOrder ?? 0,
      isActive: hallInput.isActive ?? true,
      createdAt: now,
      updatedAt: now,
    };
    this.halls.push(hallRow);
    this.insertDefaultSchedule(hallRow.id, now);
    return hallRow;
  }

  private insertDefaultSchedule(hallId: string, now: Date): void {
    for (const scheduleDay of createDefaultHallSchedule().days) {
      this.schedules.push({
        id: randomUUID(),
        hallId,
        dayOfWeek: scheduleDay.dayOfWeek,
        isWorking: scheduleDay.isWorking,
        opensAtMinute: scheduleDay.opensAtMinute,
        closesAtMinute: scheduleDay.closesAtMinute,
        createdAt: now,
        updatedAt: now,
      });
    }
  }

  async listByBusiness(businessId: string): Promise<HallRow[]> {
    return this.halls
      .filter((hall) => hall.businessId === businessId)
      .sort(
        (leftHall, rightHall) =>
          leftHall.sortOrder - rightHall.sortOrder || leftHall.name.localeCompare(rightHall.name),
      );
  }

  async findById(businessId: string, hallId: string): Promise<HallRow | undefined> {
    return this.halls.find((hall) => hall.businessId === businessId && hall.id === hallId);
  }

  async findByName(businessId: string, hallName: string): Promise<HallRow | undefined> {
    return this.halls.find(
      (hall) =>
        hall.businessId === businessId && hall.name.toLowerCase() === hallName.toLowerCase(),
    );
  }

  async createWithDefaults(hallInput: CreateHallWithDefaultsInput): Promise<HallRow> {
    const duplicateHall = await this.findByName(hallInput.businessId, hallInput.name);
    if (duplicateHall !== undefined) {
      throw new DomainError('HALL_NAME_TAKEN', 'Hall name is already taken');
    }
    const now = new Date();
    const businessHalls = this.halls.filter((hall) => hall.businessId === hallInput.businessId);
    const nextSortOrder =
      businessHalls.reduce((maxSortOrder, hall) => Math.max(maxSortOrder, hall.sortOrder), -1) + 1;
    const createdHall: HallRow = {
      id: randomUUID(),
      businessId: hallInput.businessId,
      name: hallInput.name,
      description: hallInput.description,
      capacity: hallInput.capacity,
      sortOrder: nextSortOrder,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    };
    this.halls.push(createdHall);
    this.insertDefaultSchedule(createdHall.id, now);
    this.pricingRules.push({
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
  }

  async updateById(
    businessId: string,
    hallId: string,
    hallPatch: HallPatch,
  ): Promise<HallRow | undefined> {
    const hallIndex = this.halls.findIndex(
      (hall) => hall.businessId === businessId && hall.id === hallId,
    );
    const existingHall = this.halls[hallIndex];
    if (existingHall === undefined) {
      return undefined;
    }
    if (hallPatch.name !== undefined) {
      const duplicateHall = await this.findByName(businessId, hallPatch.name);
      if (duplicateHall !== undefined && duplicateHall.id !== existingHall.id) {
        throw new DomainError('HALL_NAME_TAKEN', 'Hall name is already taken');
      }
    }
    const updatedHall: HallRow = {
      ...existingHall,
      name: hallPatch.name ?? existingHall.name,
      description:
        hallPatch.description === undefined ? existingHall.description : hallPatch.description,
      capacity: hallPatch.capacity === undefined ? existingHall.capacity : hallPatch.capacity,
      sortOrder: hallPatch.sortOrder ?? existingHall.sortOrder,
      isActive: hallPatch.isActive ?? existingHall.isActive,
      updatedAt: new Date(),
    };
    this.halls[hallIndex] = updatedHall;
    return updatedHall;
  }

  async listScheduleDays(hallId: string): Promise<HallScheduleRow[]> {
    return this.schedules
      .filter((scheduleRow) => scheduleRow.hallId === hallId)
      .sort((leftRow, rightRow) => leftRow.dayOfWeek - rightRow.dayOfWeek);
  }

  async upsertScheduleDays(
    hallId: string,
    scheduleDays: readonly HallScheduleDay[],
  ): Promise<HallScheduleRow[]> {
    const now = new Date();
    for (const scheduleDay of scheduleDays) {
      const existingRow = this.schedules.find(
        (scheduleRow) =>
          scheduleRow.hallId === hallId && scheduleRow.dayOfWeek === scheduleDay.dayOfWeek,
      );
      if (existingRow === undefined) {
        this.schedules.push({
          id: randomUUID(),
          hallId,
          dayOfWeek: scheduleDay.dayOfWeek,
          isWorking: scheduleDay.isWorking,
          opensAtMinute: scheduleDay.opensAtMinute,
          closesAtMinute: scheduleDay.closesAtMinute,
          createdAt: now,
          updatedAt: now,
        });
      } else {
        existingRow.isWorking = scheduleDay.isWorking;
        existingRow.opensAtMinute = scheduleDay.opensAtMinute;
        existingRow.closesAtMinute = scheduleDay.closesAtMinute;
        existingRow.updatedAt = now;
      }
    }
    return this.listScheduleDays(hallId);
  }
}

describe('Halls HTTP flow', () => {
  let app: INestApplication;
  let hallsRepository: InMemoryHallsRepository;
  let memberships: InMemoryBusinessMemberships;
  let sessionService: SessionService;
  let hallsService: HallsService;
  let businessId: string;
  let otherBusinessId: string;
  let ownerUserId: string;
  let adminUserId: string;
  let strangerUserId: string;
  let ownerCookie: string;
  let adminCookie: string;
  let strangerCookie: string;

  beforeAll(async () => {
    hallsRepository = new InMemoryHallsRepository();
    memberships = new InMemoryBusinessMemberships();

    const moduleRef = await Test.createTestingModule({
      imports: [
        JwtModule.register({
          secret: testSessionSecret,
          signOptions: { expiresIn: '30d' },
        }),
      ],
      controllers: [HallsController],
      providers: [
        HallsService,
        BusinessMemberGuard,
        SessionService,
        { provide: HallsRepository, useValue: hallsRepository },
        { provide: BusinessesRepository, useValue: memberships },
        { provide: APP_GUARD, useClass: AuthGuard },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    app.use(requestContextMiddleware);
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new StandardSchemaValidationPipe({
        exceptionFactory: createValidationExceptionFactory(),
      }),
    );
    app.useGlobalFilters(new ApiExceptionFilter());
    await app.init();
    sessionService = moduleRef.get(SessionService);
    hallsService = moduleRef.get(HallsService);
  });

  beforeEach(async () => {
    hallsRepository.halls.length = 0;
    hallsRepository.schedules.length = 0;
    hallsRepository.pricingRules.length = 0;
    memberships.memberships.length = 0;

    businessId = randomUUID();
    otherBusinessId = randomUUID();
    ownerUserId = randomUUID();
    adminUserId = randomUUID();
    strangerUserId = randomUUID();
    memberships.addMember(businessId, ownerUserId, 'owner');
    memberships.addMember(businessId, adminUserId, 'admin');
    memberships.addMember(otherBusinessId, strangerUserId, 'owner');

    ownerCookie = await signIn(ownerUserId);
    adminCookie = await signIn(adminUserId);
    strangerCookie = await signIn(strangerUserId);
  });

  afterAll(async () => {
    await app.close();
  });

  async function signIn(userId: string): Promise<string> {
    const sessionToken = await sessionService.issueSessionToken({
      id: userId,
      phone: '+79000000001',
      name: null,
    });
    return `session=${sessionToken}`;
  }

  it('requires a session and membership to access halls', async () => {
    await request(app.getHttpServer()).get(`/api/businesses/${businessId}/halls`).expect(401);

    const strangerResponse = await request(app.getHttpServer())
      .get(`/api/businesses/${businessId}/halls`)
      .set('Cookie', strangerCookie)
      .expect(404);
    expect(strangerResponse.body.code).toBe('BUSINESS_NOT_FOUND');

    await request(app.getHttpServer())
      .get('/api/businesses/not-a-uuid/halls')
      .set('Cookie', ownerCookie)
      .expect(404)
      .expect((malformedResponse) => {
        expect(malformedResponse.body.code).toBe('BUSINESS_NOT_FOUND');
      });
  });

  it('lists only halls of the requested business including inactive ones', async () => {
    const activeHall = hallsRepository.seedHall({ businessId, name: 'Зал А', sortOrder: 0 });
    const inactiveHall = hallsRepository.seedHall({
      businessId,
      name: 'Зал Б',
      isActive: false,
      sortOrder: 1,
    });
    hallsRepository.seedHall({ businessId: otherBusinessId, name: 'Чужой зал' });

    const listResponse = await request(app.getHttpServer())
      .get(`/api/businesses/${businessId}/halls`)
      .set('Cookie', adminCookie)
      .expect(200);

    expect(listResponse.body).toHaveLength(2);
    expect(
      listResponse.body.map((hall: { id: string; name: string; isActive: boolean }) => [
        hall.id,
        hall.name,
        hall.isActive,
      ]),
    ).toEqual([
      [activeHall.id, 'Зал А', true],
      [inactiveHall.id, 'Зал Б', false],
    ]);
  });

  it('creates a hall with the default schedule and fallback pricing rule', async () => {
    const createResponse = await request(app.getHttpServer())
      .post(`/api/businesses/${businessId}/halls`)
      .set('Cookie', adminCookie)
      .send({ name: '  Большой зал  ', capacity: 40, description: '  Сцена и проектор  ' })
      .expect(201);

    expect(createResponse.body).toEqual({
      id: expect.any(String),
      businessId,
      name: 'Большой зал',
      description: 'Сцена и проектор',
      capacity: 40,
      sortOrder: 0,
      isActive: true,
      createdAt: expect.any(String),
      updatedAt: expect.any(String),
    });

    const createdHallId = createResponse.body.id as string;
    const scheduleRows = hallsRepository.schedules.filter((row) => row.hallId === createdHallId);
    expect(scheduleRows).toHaveLength(7);
    expect(
      scheduleRows.every(
        (row) => row.isWorking && row.opensAtMinute === 600 && row.closesAtMinute === 1320,
      ),
    ).toBe(true);
    expect(hallsRepository.pricingRules).toEqual([
      {
        businessId,
        hallId: createdHallId,
        dayOfWeek: null,
        startsAtMinute: 0,
        endsAtMinute: 1440,
        durationFromMinutes: 0,
        pricePerHour: 150_000,
        isFallback: true,
      },
    ]);
  });

  it('uses the requested base hourly rate and increments sort order', async () => {
    hallsRepository.seedHall({ businessId, name: 'Зал А', sortOrder: 0 });

    const createResponse = await request(app.getHttpServer())
      .post(`/api/businesses/${businessId}/halls`)
      .set('Cookie', ownerCookie)
      .send({ name: 'Зал Б', baseHourlyRate: 200_000 })
      .expect(201);

    expect(createResponse.body.sortOrder).toBe(1);
    expect(createResponse.body.description).toBeNull();
    expect(createResponse.body.capacity).toBeNull();
    expect(
      hallsRepository.pricingRules.find((rule) => rule.hallId === createResponse.body.id),
    ).toMatchObject({
      pricePerHour: 200_000,
      dayOfWeek: null,
      startsAtMinute: 0,
      endsAtMinute: 1440,
    });
  });

  it('keeps hall names unique per business ignoring case', async () => {
    hallsRepository.seedHall({ businessId, name: 'Зал А' });
    hallsRepository.seedHall({ businessId: otherBusinessId, name: 'Зал В' });

    const duplicateResponse = await request(app.getHttpServer())
      .post(`/api/businesses/${businessId}/halls`)
      .set('Cookie', ownerCookie)
      .send({ name: 'зал а' })
      .expect(409);
    expect(duplicateResponse.body.code).toBe('HALL_NAME_TAKEN');

    // The same name in another business is allowed.
    await request(app.getHttpServer())
      .post(`/api/businesses/${otherBusinessId}/halls`)
      .set('Cookie', strangerCookie)
      .send({ name: 'Зал А' })
      .expect(201);
  });

  it('validates the create hall body', async () => {
    const invalidResponse = await request(app.getHttpServer())
      .post(`/api/businesses/${businessId}/halls`)
      .set('Cookie', ownerCookie)
      .send({ name: '', capacity: 0, baseHourlyRate: -1 })
      .expect(400);

    expect(invalidResponse.body.code).toBe('VALIDATION_FAILED');
    expect(invalidResponse.body.details.map((issue: { path: string }) => issue.path)).toEqual(
      expect.arrayContaining(['name', 'capacity', 'baseHourlyRate']),
    );
  });

  it('reads, updates and soft-deletes a hall inside the tenant', async () => {
    const hall = hallsRepository.seedHall({ businessId, name: 'Зал А' });
    const otherHall = hallsRepository.seedHall({ businessId, name: 'Зал Б', sortOrder: 1 });
    const foreignHall = hallsRepository.seedHall({ businessId: otherBusinessId, name: 'Чужой' });

    const getResponse = await request(app.getHttpServer())
      .get(`/api/businesses/${businessId}/halls/${hall.id}`)
      .set('Cookie', adminCookie)
      .expect(200);
    expect(getResponse.body.name).toBe('Зал А');

    const foreignResponse = await request(app.getHttpServer())
      .get(`/api/businesses/${businessId}/halls/${foreignHall.id}`)
      .set('Cookie', ownerCookie)
      .expect(404);
    expect(foreignResponse.body.code).toBe('HALL_NOT_FOUND');

    await request(app.getHttpServer())
      .get(`/api/businesses/${businessId}/halls/not-a-uuid`)
      .set('Cookie', ownerCookie)
      .expect(404)
      .expect((malformedResponse) => {
        expect(malformedResponse.body.code).toBe('HALL_NOT_FOUND');
      });

    const patchResponse = await request(app.getHttpServer())
      .patch(`/api/businesses/${businessId}/halls/${hall.id}`)
      .set('Cookie', adminCookie)
      .send({ name: 'Большой зал', capacity: 30, description: null })
      .expect(200);
    expect(patchResponse.body).toMatchObject({
      name: 'Большой зал',
      capacity: 30,
      description: null,
    });

    const renameConflict = await request(app.getHttpServer())
      .patch(`/api/businesses/${businessId}/halls/${hall.id}`)
      .set('Cookie', adminCookie)
      .send({ name: 'зал б' })
      .expect(409);
    expect(renameConflict.body.code).toBe('HALL_NAME_TAKEN');

    const foreignPatch = await request(app.getHttpServer())
      .patch(`/api/businesses/${businessId}/halls/${foreignHall.id}`)
      .set('Cookie', ownerCookie)
      .send({ name: 'Взлом' })
      .expect(404);
    expect(foreignPatch.body.code).toBe('HALL_NOT_FOUND');

    await request(app.getHttpServer())
      .patch(`/api/businesses/${businessId}/halls/${hall.id}`)
      .set('Cookie', ownerCookie)
      .send({ capacity: 0 })
      .expect(400);

    await request(app.getHttpServer())
      .delete(`/api/businesses/${businessId}/halls/${hall.id}`)
      .set('Cookie', adminCookie)
      .expect(204);
    await request(app.getHttpServer())
      .delete(`/api/businesses/${businessId}/halls/${hall.id}`)
      .set('Cookie', adminCookie)
      .expect(204);

    const deactivatedHall = await request(app.getHttpServer())
      .get(`/api/businesses/${businessId}/halls/${hall.id}`)
      .set('Cookie', ownerCookie)
      .expect(200);
    expect(deactivatedHall.body.isActive).toBe(false);

    const reactivatedHall = await request(app.getHttpServer())
      .patch(`/api/businesses/${businessId}/halls/${hall.id}`)
      .set('Cookie', ownerCookie)
      .send({ isActive: true })
      .expect(200);
    expect(reactivatedHall.body.isActive).toBe(true);

    await request(app.getHttpServer())
      .delete(`/api/businesses/${businessId}/halls/${foreignHall.id}`)
      .set('Cookie', ownerCookie)
      .expect(404);
    expect(otherHall.isActive).toBe(true);
  });

  it('reads and replaces the weekly schedule', async () => {
    const hall = hallsRepository.seedHall({ businessId, name: 'Зал А' });

    const defaultResponse = await request(app.getHttpServer())
      .get(`/api/businesses/${businessId}/halls/${hall.id}/schedule`)
      .set('Cookie', adminCookie)
      .expect(200);
    expect(defaultResponse.body.days).toHaveLength(7);
    expect(defaultResponse.body.days[0]).toEqual({
      dayOfWeek: 1,
      isWorking: true,
      opensAtMinute: 600,
      closesAtMinute: 1320,
    });
    expect(defaultResponse.body.days[6].dayOfWeek).toBe(7);

    const updatedSchedule: HallSchedule = {
      days: createDefaultHallSchedule().days.map((scheduleDay) => {
        if (scheduleDay.dayOfWeek === 6) {
          return { dayOfWeek: 6, isWorking: true, opensAtMinute: 720, closesAtMinute: 1080 };
        }
        if (scheduleDay.dayOfWeek === 7) {
          return { dayOfWeek: 7, isWorking: false, opensAtMinute: 1320, closesAtMinute: 0 };
        }
        return { ...scheduleDay, opensAtMinute: 540, closesAtMinute: 1260 };
      }),
    };

    const putResponse = await request(app.getHttpServer())
      .put(`/api/businesses/${businessId}/halls/${hall.id}/schedule`)
      .set('Cookie', adminCookie)
      .send(updatedSchedule)
      .expect(200);
    expect(putResponse.body).toEqual(updatedSchedule);

    const savedResponse = await request(app.getHttpServer())
      .get(`/api/businesses/${businessId}/halls/${hall.id}/schedule`)
      .set('Cookie', ownerCookie)
      .expect(200);
    expect(savedResponse.body).toEqual(updatedSchedule);
  });

  it('rejects invalid schedules in the request schema and in the service', async () => {
    const hall = hallsRepository.seedHall({ businessId, name: 'Зал А' });
    const invalidDays = createDefaultHallSchedule().days.map((scheduleDay, dayIndex) =>
      dayIndex === 0 ? { ...scheduleDay, opensAtMinute: 1320, closesAtMinute: 600 } : scheduleDay,
    );

    const schemaResponse = await request(app.getHttpServer())
      .put(`/api/businesses/${businessId}/halls/${hall.id}/schedule`)
      .set('Cookie', ownerCookie)
      .send({ days: invalidDays })
      .expect(400);
    expect(schemaResponse.body.code).toBe('VALIDATION_FAILED');
    expect(schemaResponse.body.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ path: 'days.0.closesAtMinute' })]),
    );

    const duplicateDays = createDefaultHallSchedule().days.map((scheduleDay, dayIndex) =>
      dayIndex === 1 ? { ...scheduleDay, dayOfWeek: 1 } : scheduleDay,
    );
    const duplicateResponse = await request(app.getHttpServer())
      .put(`/api/businesses/${businessId}/halls/${hall.id}/schedule`)
      .set('Cookie', ownerCookie)
      .send({ days: duplicateDays })
      .expect(400);
    expect(duplicateResponse.body.code).toBe('VALIDATION_FAILED');

    const shortResponse = await request(app.getHttpServer())
      .put(`/api/businesses/${businessId}/halls/${hall.id}/schedule`)
      .set('Cookie', ownerCookie)
      .send({ days: createDefaultHallSchedule().days.slice(0, 6) })
      .expect(400);
    expect(shortResponse.body.code).toBe('VALIDATION_FAILED');

    await expect(
      hallsService.replaceSchedule({ businessId, userId: ownerUserId, role: 'owner' }, hall.id, {
        days: invalidDays,
      }),
    ).rejects.toMatchObject({ code: 'SCHEDULE_INVALID', httpStatus: 422 });
  });

  it('hides schedules of foreign halls behind HALL_NOT_FOUND', async () => {
    const foreignHall = hallsRepository.seedHall({ businessId: otherBusinessId, name: 'Чужой' });

    const getResponse = await request(app.getHttpServer())
      .get(`/api/businesses/${businessId}/halls/${foreignHall.id}/schedule`)
      .set('Cookie', ownerCookie)
      .expect(404);
    expect(getResponse.body.code).toBe('HALL_NOT_FOUND');

    const putResponse = await request(app.getHttpServer())
      .put(`/api/businesses/${businessId}/halls/${foreignHall.id}/schedule`)
      .set('Cookie', ownerCookie)
      .send(createDefaultHallSchedule())
      .expect(404);
    expect(putResponse.body.code).toBe('HALL_NOT_FOUND');
  });
});
