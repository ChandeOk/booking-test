import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import {
  type BusinessMemberRole,
  createDefaultHallSchedule,
  type HallScheduleDay,
} from '@booking/contracts';
import { type INestApplication, StandardSchemaValidationPipe } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ApiExceptionFilter } from '../../common/errors/api-exception.filter';
import { requestContextMiddleware } from '../../common/http/request-context.middleware';
import { createValidationExceptionFactory } from '../../common/validation/validation-exception.factory';
import type { BusinessRow, HallRow, HallScheduleRow, PricingRuleRow } from '../../database/schema';
import { AuthGuard } from '../auth/guards/auth.guard';
import { BusinessMemberGuard } from '../auth/guards/business-member.guard';
import { SessionService } from '../auth/session.service';
import { BusinessesRepository } from '../businesses/businesses.repository';
import { HallsRepository } from '../halls/halls.repository';
import { HallsService } from '../halls/halls.service';
import { PricingController, PublicPricingController } from './pricing.controller';
import { PricingService } from './pricing.service';
import type { CreatePricingRuleRowInput, PricingRulePatch } from './pricing-rules.repository';
import { PricingRulesRepository } from './pricing-rules.repository';

const testSessionSecret = 'test-session-secret-with-32-characters!!';

class InMemoryBusinessesRepository {
  readonly businesses: BusinessRow[] = [];
  readonly memberships: { businessId: string; userId: string; role: BusinessMemberRole }[] = [];

  addBusiness(businessInput: {
    name: string;
    slug: string;
    timezone?: string;
    ownerUserId: string;
  }): BusinessRow {
    const now = new Date();
    const businessRow: BusinessRow = {
      id: randomUUID(),
      name: businessInput.name,
      slug: businessInput.slug,
      timezone: businessInput.timezone ?? 'Europe/Moscow',
      ownerUserId: businessInput.ownerUserId,
      createdAt: now,
      updatedAt: now,
    };
    this.businesses.push(businessRow);
    this.memberships.push({
      businessId: businessRow.id,
      userId: businessInput.ownerUserId,
      role: 'owner',
    });
    return businessRow;
  }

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

  async findById(businessId: string): Promise<BusinessRow | undefined> {
    return this.businesses.find((business) => business.id === businessId);
  }

  async findBySlug(slug: string): Promise<BusinessRow | undefined> {
    return this.businesses.find((business) => business.slug === slug);
  }
}

class InMemoryHallsRepository {
  readonly halls: HallRow[] = [];
  readonly schedules: HallScheduleRow[] = [];

  seedHall(hallInput: {
    businessId: string;
    name: string;
    isActive?: boolean;
    scheduleDays?: readonly HallScheduleDay[];
  }): HallRow {
    const now = new Date();
    const hallRow: HallRow = {
      id: randomUUID(),
      businessId: hallInput.businessId,
      name: hallInput.name,
      description: null,
      capacity: null,
      sortOrder: 0,
      isActive: hallInput.isActive ?? true,
      createdAt: now,
      updatedAt: now,
    };
    this.halls.push(hallRow);
    for (const scheduleDay of hallInput.scheduleDays ?? createDefaultHallSchedule().days) {
      this.schedules.push({
        id: randomUUID(),
        hallId: hallRow.id,
        dayOfWeek: scheduleDay.dayOfWeek,
        isWorking: scheduleDay.isWorking,
        opensAtMinute: scheduleDay.opensAtMinute,
        closesAtMinute: scheduleDay.closesAtMinute,
        createdAt: now,
        updatedAt: now,
      });
    }
    return hallRow;
  }

  async findById(businessId: string, hallId: string): Promise<HallRow | undefined> {
    return this.halls.find((hall) => hall.businessId === businessId && hall.id === hallId);
  }

  async listScheduleDays(hallId: string): Promise<HallScheduleRow[]> {
    return this.schedules
      .filter((scheduleRow) => scheduleRow.hallId === hallId)
      .sort((leftRow, rightRow) => leftRow.dayOfWeek - rightRow.dayOfWeek);
  }
}

class InMemoryPricingRulesRepository {
  readonly rules: PricingRuleRow[] = [];

  seedRule(ruleInput: {
    businessId: string;
    hallId: string;
    dayOfWeek: number | null;
    startsAtMinute: number;
    endsAtMinute: number;
    durationFromMinutes?: number;
    pricePerHour: number;
    isFallback?: boolean;
  }): PricingRuleRow {
    const now = new Date();
    const ruleRow: PricingRuleRow = {
      id: randomUUID(),
      businessId: ruleInput.businessId,
      hallId: ruleInput.hallId,
      dayOfWeek: ruleInput.dayOfWeek,
      startsAtMinute: ruleInput.startsAtMinute,
      endsAtMinute: ruleInput.endsAtMinute,
      durationFromMinutes: ruleInput.durationFromMinutes ?? 0,
      pricePerHour: ruleInput.pricePerHour,
      isFallback: ruleInput.isFallback ?? false,
      createdAt: now,
      updatedAt: now,
    };
    this.rules.push(ruleRow);
    return ruleRow;
  }

  async listByHall(businessId: string, hallId: string): Promise<PricingRuleRow[]> {
    return this.rules
      .filter((rule) => rule.businessId === businessId && rule.hallId === hallId)
      .sort(
        (leftRule, rightRule) =>
          leftRule.durationFromMinutes - rightRule.durationFromMinutes ||
          Number(leftRule.dayOfWeek !== null) - Number(rightRule.dayOfWeek !== null) ||
          (leftRule.dayOfWeek ?? 0) - (rightRule.dayOfWeek ?? 0) ||
          leftRule.startsAtMinute - rightRule.startsAtMinute ||
          leftRule.id.localeCompare(rightRule.id),
      );
  }

  async findById(
    businessId: string,
    hallId: string,
    ruleId: string,
  ): Promise<PricingRuleRow | undefined> {
    return this.rules.find(
      (rule) => rule.businessId === businessId && rule.hallId === hallId && rule.id === ruleId,
    );
  }

  async create(ruleInput: CreatePricingRuleRowInput): Promise<PricingRuleRow> {
    const now = new Date();
    const ruleRow: PricingRuleRow = {
      id: randomUUID(),
      ...ruleInput,
      isFallback: false,
      createdAt: now,
      updatedAt: now,
    };
    this.rules.push(ruleRow);
    return ruleRow;
  }

  async updateById(
    businessId: string,
    hallId: string,
    ruleId: string,
    rulePatch: PricingRulePatch,
  ): Promise<PricingRuleRow | undefined> {
    const ruleIndex = this.rules.findIndex(
      (rule) => rule.businessId === businessId && rule.hallId === hallId && rule.id === ruleId,
    );
    const existingRule = this.rules[ruleIndex];
    if (existingRule === undefined) {
      return undefined;
    }
    const updatedRule: PricingRuleRow = {
      ...existingRule,
      dayOfWeek: rulePatch.dayOfWeek === undefined ? existingRule.dayOfWeek : rulePatch.dayOfWeek,
      startsAtMinute: rulePatch.startsAtMinute ?? existingRule.startsAtMinute,
      endsAtMinute: rulePatch.endsAtMinute ?? existingRule.endsAtMinute,
      durationFromMinutes: rulePatch.durationFromMinutes ?? existingRule.durationFromMinutes,
      pricePerHour: rulePatch.pricePerHour ?? existingRule.pricePerHour,
      updatedAt: new Date(),
    };
    this.rules[ruleIndex] = updatedRule;
    return updatedRule;
  }

  async deleteById(businessId: string, hallId: string, ruleId: string): Promise<boolean> {
    const ruleIndex = this.rules.findIndex(
      (rule) => rule.businessId === businessId && rule.hallId === hallId && rule.id === ruleId,
    );
    if (ruleIndex === -1) {
      return false;
    }
    this.rules.splice(ruleIndex, 1);
    return true;
  }
}

describe('Pricing HTTP flow', () => {
  let app: INestApplication;
  let businessesRepository: InMemoryBusinessesRepository;
  let hallsRepository: InMemoryHallsRepository;
  let pricingRulesRepository: InMemoryPricingRulesRepository;
  let sessionService: SessionService;
  let pricingService: PricingService;

  let businessAId: string;
  let businessBId: string;
  let hallA1Id: string;
  let hallA2Id: string;
  let hallB1Id: string;
  let fallbackRuleA1Id: string;
  let ownerUserId: string;
  let adminUserId: string;
  let strangerUserId: string;
  let ownerCookie: string;
  let adminCookie: string;
  let strangerCookie: string;

  beforeAll(async () => {
    businessesRepository = new InMemoryBusinessesRepository();
    hallsRepository = new InMemoryHallsRepository();
    pricingRulesRepository = new InMemoryPricingRulesRepository();

    const moduleRef = await Test.createTestingModule({
      imports: [
        JwtModule.register({
          secret: testSessionSecret,
          signOptions: { expiresIn: '30d' },
        }),
      ],
      controllers: [PricingController, PublicPricingController],
      providers: [
        PricingService,
        HallsService,
        BusinessMemberGuard,
        SessionService,
        { provide: BusinessesRepository, useValue: businessesRepository },
        { provide: HallsRepository, useValue: hallsRepository },
        { provide: PricingRulesRepository, useValue: pricingRulesRepository },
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
    pricingService = moduleRef.get(PricingService);
  });

  beforeEach(async () => {
    businessesRepository.businesses.length = 0;
    businessesRepository.memberships.length = 0;
    hallsRepository.halls.length = 0;
    hallsRepository.schedules.length = 0;
    pricingRulesRepository.rules.length = 0;

    ownerUserId = randomUUID();
    adminUserId = randomUUID();
    strangerUserId = randomUUID();

    const businessA = businessesRepository.addBusiness({
      name: 'Studio A',
      slug: 'studio-a',
      ownerUserId,
    });
    businessAId = businessA.id;
    businessesRepository.addMember(businessAId, adminUserId, 'admin');
    const businessB = businessesRepository.addBusiness({
      name: 'Studio B',
      slug: 'studio-b',
      timezone: 'Asia/Yekaterinburg',
      ownerUserId: strangerUserId,
    });
    businessBId = businessB.id;

    const hallA1 = hallsRepository.seedHall({ businessId: businessAId, name: 'Hall A1' });
    hallA1Id = hallA1.id;
    const hallA2 = hallsRepository.seedHall({
      businessId: businessAId,
      name: 'Hall A2',
      isActive: false,
    });
    hallA2Id = hallA2.id;
    const hallB1 = hallsRepository.seedHall({ businessId: businessBId, name: 'Hall B1' });
    hallB1Id = hallB1.id;

    fallbackRuleA1Id = pricingRulesRepository.seedRule({
      businessId: businessAId,
      hallId: hallA1Id,
      dayOfWeek: null,
      startsAtMinute: 0,
      endsAtMinute: 1440,
      pricePerHour: 150_000,
      isFallback: true,
    }).id;
    pricingRulesRepository.seedRule({
      businessId: businessAId,
      hallId: hallA2Id,
      dayOfWeek: null,
      startsAtMinute: 0,
      endsAtMinute: 1440,
      pricePerHour: 100_000,
      isFallback: true,
    });
    pricingRulesRepository.seedRule({
      businessId: businessBId,
      hallId: hallB1Id,
      dayOfWeek: null,
      startsAtMinute: 0,
      endsAtMinute: 1440,
      pricePerHour: 120_000,
      isFallback: true,
    });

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

  function pricingRulesPath(businessId: string, hallId: string): string {
    return `/api/businesses/${businessId}/halls/${hallId}/pricing-rules`;
  }

  it('requires a session and tenant membership', async () => {
    await request(app.getHttpServer()).get(pricingRulesPath(businessAId, hallA1Id)).expect(401);

    const strangerResponse = await request(app.getHttpServer())
      .get(pricingRulesPath(businessAId, hallA1Id))
      .set('Cookie', strangerCookie)
      .expect(404);
    expect(strangerResponse.body.code).toBe('BUSINESS_NOT_FOUND');

    const foreignHallResponse = await request(app.getHttpServer())
      .get(pricingRulesPath(businessAId, hallB1Id))
      .set('Cookie', ownerCookie)
      .expect(404);
    expect(foreignHallResponse.body.code).toBe('HALL_NOT_FOUND');

    const listResponse = await request(app.getHttpServer())
      .get(pricingRulesPath(businessAId, hallA1Id))
      .set('Cookie', adminCookie)
      .expect(200);
    expect(listResponse.body).toHaveLength(1);
    expect(listResponse.body[0]).toMatchObject({
      id: fallbackRuleA1Id,
      dayOfWeek: null,
      startsAtMinute: 0,
      endsAtMinute: 1440,
      durationFromMinutes: 0,
      pricePerHour: 150_000,
      isFallback: true,
    });
  });

  it('creates rules including a zero hourly rate and validates fields', async () => {
    const createResponse = await request(app.getHttpServer())
      .post(pricingRulesPath(businessAId, hallA1Id))
      .set('Cookie', adminCookie)
      .send({
        dayOfWeek: 1,
        startsAtMinute: 600,
        endsAtMinute: 720,
        durationFromMinutes: 0,
        pricePerHour: 0,
      })
      .expect(201);
    expect(createResponse.body).toMatchObject({
      businessId: businessAId,
      hallId: hallA1Id,
      dayOfWeek: 1,
      startsAtMinute: 600,
      endsAtMinute: 720,
      durationFromMinutes: 0,
      pricePerHour: 0,
      isFallback: false,
    });
    expect(pricingRulesRepository.rules.filter((rule) => rule.hallId === hallA1Id)).toHaveLength(2);

    const invalidResponse = await request(app.getHttpServer())
      .post(pricingRulesPath(businessAId, hallA1Id))
      .set('Cookie', ownerCookie)
      .send({
        dayOfWeek: 8,
        startsAtMinute: 720,
        endsAtMinute: 600,
        durationFromMinutes: -1,
        pricePerHour: -1,
      })
      .expect(400);
    expect(invalidResponse.body.code).toBe('VALIDATION_FAILED');
    expect(invalidResponse.body.details.map((issue: { path: string }) => issue.path)).toEqual(
      expect.arrayContaining(['dayOfWeek', 'endsAtMinute', 'durationFromMinutes', 'pricePerHour']),
    );

    await expect(
      pricingService.createRule(
        { businessId: businessAId, userId: ownerUserId, role: 'owner' },
        hallA1Id,
        {
          dayOfWeek: 1,
          startsAtMinute: 600,
          endsAtMinute: 600,
          durationFromMinutes: 0,
          pricePerHour: 100,
        },
      ),
    ).rejects.toMatchObject({ code: 'PRICING_RULE_INVALID', httpStatus: 422 });
  });

  it('rejects ambiguous overlaps and allows touching windows and other thresholds', async () => {
    const anyDayConflict = await request(app.getHttpServer())
      .post(pricingRulesPath(businessAId, hallA1Id))
      .set('Cookie', ownerCookie)
      .send({ dayOfWeek: null, startsAtMinute: 1080, endsAtMinute: 1320, pricePerHour: 180_000 })
      .expect(409);
    expect(anyDayConflict.body.code).toBe('PRICING_RULE_CONFLICT');
    expect(anyDayConflict.body.details.conflictingRuleId).toBe(fallbackRuleA1Id);

    await request(app.getHttpServer())
      .post(pricingRulesPath(businessAId, hallA1Id))
      .set('Cookie', ownerCookie)
      .send({
        dayOfWeek: null,
        startsAtMinute: 0,
        endsAtMinute: 1440,
        durationFromMinutes: 180,
        pricePerHour: 120_000,
      })
      .expect(201);

    await request(app.getHttpServer())
      .post(pricingRulesPath(businessAId, hallA1Id))
      .set('Cookie', ownerCookie)
      .send({ dayOfWeek: 1, startsAtMinute: 600, endsAtMinute: 840, pricePerHour: 200_000 })
      .expect(201);

    const overlapResponse = await request(app.getHttpServer())
      .post(pricingRulesPath(businessAId, hallA1Id))
      .set('Cookie', ownerCookie)
      .send({ dayOfWeek: 1, startsAtMinute: 780, endsAtMinute: 1080, pricePerHour: 190_000 })
      .expect(409);
    expect(overlapResponse.body.code).toBe('PRICING_RULE_CONFLICT');

    await request(app.getHttpServer())
      .post(pricingRulesPath(businessAId, hallA1Id))
      .set('Cookie', ownerCookie)
      .send({ dayOfWeek: 1, startsAtMinute: 840, endsAtMinute: 1080, pricePerHour: 190_000 })
      .expect(201);

    await request(app.getHttpServer())
      .post(pricingRulesPath(businessAId, hallA1Id))
      .set('Cookie', ownerCookie)
      .send({
        dayOfWeek: 1,
        startsAtMinute: 600,
        endsAtMinute: 840,
        durationFromMinutes: 120,
        pricePerHour: 170_000,
      })
      .expect(201);
  });

  it('updates rules, validates the merged rule and protects the fallback rule from deletion', async () => {
    const createdRule = await request(app.getHttpServer())
      .post(pricingRulesPath(businessAId, hallA1Id))
      .set('Cookie', ownerCookie)
      .send({ dayOfWeek: 1, startsAtMinute: 600, endsAtMinute: 840, pricePerHour: 200_000 })
      .expect(201);
    const createdRuleId = createdRule.body.id as string;
    await request(app.getHttpServer())
      .post(pricingRulesPath(businessAId, hallA1Id))
      .set('Cookie', ownerCookie)
      .send({ dayOfWeek: 1, startsAtMinute: 840, endsAtMinute: 1080, pricePerHour: 180_000 })
      .expect(201);

    const patchResponse = await request(app.getHttpServer())
      .patch(`${pricingRulesPath(businessAId, hallA1Id)}/${createdRuleId}`)
      .set('Cookie', adminCookie)
      .send({ pricePerHour: 210_000, startsAtMinute: 620 })
      .expect(200);
    expect(patchResponse.body).toMatchObject({ pricePerHour: 210_000, startsAtMinute: 620 });

    const conflictPatch = await request(app.getHttpServer())
      .patch(`${pricingRulesPath(businessAId, hallA1Id)}/${createdRuleId}`)
      .set('Cookie', adminCookie)
      .send({ endsAtMinute: 960 })
      .expect(409);
    expect(conflictPatch.body.code).toBe('PRICING_RULE_CONFLICT');

    const invalidMergedPatch = await request(app.getHttpServer())
      .patch(`${pricingRulesPath(businessAId, hallA1Id)}/${createdRuleId}`)
      .set('Cookie', adminCookie)
      .send({ startsAtMinute: 1000 })
      .expect(422);
    expect(invalidMergedPatch.body.code).toBe('PRICING_RULE_INVALID');

    const missingRulePatch = await request(app.getHttpServer())
      .patch(`${pricingRulesPath(businessAId, hallA1Id)}/${randomUUID()}`)
      .set('Cookie', adminCookie)
      .send({ pricePerHour: 100 })
      .expect(404);
    expect(missingRulePatch.body.code).toBe('PRICING_RULE_NOT_FOUND');

    await request(app.getHttpServer())
      .patch(`${pricingRulesPath(businessAId, hallA1Id)}/not-a-uuid`)
      .set('Cookie', adminCookie)
      .send({ pricePerHour: 100 })
      .expect(404)
      .expect((malformedResponse) => {
        expect(malformedResponse.body.code).toBe('PRICING_RULE_NOT_FOUND');
      });

    const fallbackPatch = await request(app.getHttpServer())
      .patch(`${pricingRulesPath(businessAId, hallA1Id)}/${fallbackRuleA1Id}`)
      .set('Cookie', ownerCookie)
      .send({ startsAtMinute: 660, endsAtMinute: 1260 })
      .expect(200);
    expect(fallbackPatch.body).toMatchObject({ startsAtMinute: 660, endsAtMinute: 1260 });

    const deleteRegularResponse = await request(app.getHttpServer())
      .delete(`${pricingRulesPath(businessAId, hallA1Id)}/${createdRuleId}`)
      .set('Cookie', adminCookie)
      .expect(204);
    expect(deleteRegularResponse.text).toBe('');
    expect(pricingRulesRepository.rules.some((rule) => rule.id === createdRuleId)).toBe(false);

    const deleteFallbackResponse = await request(app.getHttpServer())
      .delete(`${pricingRulesPath(businessAId, hallA1Id)}/${fallbackRuleA1Id}`)
      .set('Cookie', ownerCookie)
      .expect(409);
    expect(deleteFallbackResponse.body.code).toBe('PRICING_RULE_CONFLICT');

    const deleteMissingResponse = await request(app.getHttpServer())
      .delete(`${pricingRulesPath(businessAId, hallA1Id)}/${randomUUID()}`)
      .set('Cookie', ownerCookie)
      .expect(404);
    expect(deleteMissingResponse.body.code).toBe('PRICING_RULE_NOT_FOUND');
  });

  it('calculates an admin quote with segments and zero discount', async () => {
    pricingRulesRepository.seedRule({
      businessId: businessAId,
      hallId: hallA1Id,
      dayOfWeek: 1,
      startsAtMinute: 600,
      endsAtMinute: 840,
      pricePerHour: 200_000,
    });
    const eveningRule = pricingRulesRepository.seedRule({
      businessId: businessAId,
      hallId: hallA1Id,
      dayOfWeek: 1,
      startsAtMinute: 1080,
      endsAtMinute: 1320,
      pricePerHour: 120_000,
    });

    // Monday 13:00–19:00 Moscow time = 10:00–16:00 UTC.
    const quoteResponse = await request(app.getHttpServer())
      .post(`/api/businesses/${businessAId}/pricing/quote`)
      .set('Cookie', adminCookie)
      .send({
        hallId: hallA1Id,
        startsAt: '2026-12-28T10:00:00.000Z',
        endsAt: '2026-12-28T16:00:00.000Z',
      })
      .expect(200);

    expect(quoteResponse.body).toMatchObject({
      baseAmount: 920_000,
      discountAmount: 0,
      totalAmount: 920_000,
      totalMinutes: 360,
    });
    expect(
      quoteResponse.body.segments.map((segment: { minutes: number }) => segment.minutes),
    ).toEqual([60, 240, 60]);
    expect(
      quoteResponse.body.segments.map(
        (segment: { pricingRuleId: string }) => segment.pricingRuleId,
      ),
    ).toEqual([expect.any(String), fallbackRuleA1Id, eveningRule.id]);
    expect(quoteResponse.body.segments[0]).toMatchObject({
      from: '2026-12-28T10:00:00.000Z',
      to: '2026-12-28T11:00:00.000Z',
      dayOfWeek: 1,
      pricePerHour: 200_000,
      amount: 200_000,
    });

    // An inactive hall is still available for the admin quote.
    const inactiveHallQuote = await request(app.getHttpServer())
      .post(`/api/businesses/${businessAId}/pricing/quote`)
      .set('Cookie', ownerCookie)
      .send({
        hallId: hallA2Id,
        startsAt: '2026-12-28T07:00:00.000Z',
        endsAt: '2026-12-28T08:00:00.000Z',
      })
      .expect(200);
    expect(inactiveHallQuote.body.baseAmount).toBe(100_000);

    const foreignHallQuote = await request(app.getHttpServer())
      .post(`/api/businesses/${businessAId}/pricing/quote`)
      .set('Cookie', ownerCookie)
      .send({
        hallId: hallB1Id,
        startsAt: '2026-12-28T07:00:00.000Z',
        endsAt: '2026-12-28T08:00:00.000Z',
      })
      .expect(404);
    expect(foreignHallQuote.body.code).toBe('HALL_NOT_FOUND');
  });

  it('validates quote duration, working hours, range and pricing coverage', async () => {
    // Monday 10:00–10:20 Moscow time: shorter than 30 minutes.
    const shortQuote = await request(app.getHttpServer())
      .post(`/api/businesses/${businessAId}/pricing/quote`)
      .set('Cookie', ownerCookie)
      .send({
        hallId: hallA1Id,
        startsAt: '2026-12-28T07:00:00.000Z',
        endsAt: '2026-12-28T07:20:00.000Z',
      })
      .expect(422);
    expect(shortQuote.body.code).toBe('BOOKING_DURATION_OUT_OF_RANGE');

    // Monday 09:00–10:00 Moscow time: before the hall opens at 10:00.
    const earlyQuote = await request(app.getHttpServer())
      .post(`/api/businesses/${businessAId}/pricing/quote`)
      .set('Cookie', ownerCookie)
      .send({
        hallId: hallA1Id,
        startsAt: '2026-12-28T06:00:00.000Z',
        endsAt: '2026-12-28T07:00:00.000Z',
      })
      .expect(422);
    expect(earlyQuote.body.code).toBe('BOOKING_OUTSIDE_WORKING_HOURS');

    const equalRangeQuote = await request(app.getHttpServer())
      .post(`/api/businesses/${businessAId}/pricing/quote`)
      .set('Cookie', ownerCookie)
      .send({
        hallId: hallA1Id,
        startsAt: '2026-12-28T07:00:00.000Z',
        endsAt: '2026-12-28T07:00:00.000Z',
      })
      .expect(400);
    expect(equalRangeQuote.body.code).toBe('VALIDATION_FAILED');

    const nonWholeMinuteQuote = await request(app.getHttpServer())
      .post(`/api/businesses/${businessAId}/pricing/quote`)
      .set('Cookie', ownerCookie)
      .send({
        hallId: hallA1Id,
        startsAt: '2026-12-28T07:00:30.000Z',
        endsAt: '2026-12-28T08:00:30.000Z',
      })
      .expect(422);
    expect(nonWholeMinuteQuote.body.code).toBe('INVALID_TIME_RANGE');

    // Narrow the fallback rule to 11:00–21:00 so 10:00–11:00 is uncovered by pricing.
    await request(app.getHttpServer())
      .patch(`${pricingRulesPath(businessAId, hallA1Id)}/${fallbackRuleA1Id}`)
      .set('Cookie', ownerCookie)
      .send({ startsAtMinute: 660, endsAtMinute: 1260 })
      .expect(200);

    const uncoveredQuote = await request(app.getHttpServer())
      .post(`/api/businesses/${businessAId}/pricing/quote`)
      .set('Cookie', ownerCookie)
      .send({
        hallId: hallA1Id,
        startsAt: '2026-12-28T07:00:00.000Z',
        endsAt: '2026-12-28T08:30:00.000Z',
      })
      .expect(422);
    expect(uncoveredQuote.body.code).toBe('PRICING_RULE_MISSING');
  });

  it('serves a public quote only for active halls of the business slug', async () => {
    pricingRulesRepository.seedRule({
      businessId: businessAId,
      hallId: hallA1Id,
      dayOfWeek: 1,
      startsAtMinute: 600,
      endsAtMinute: 720,
      pricePerHour: 200_000,
    });

    const publicQuote = await request(app.getHttpServer())
      .post('/api/public/businesses/studio-a/pricing/quote')
      .send({
        hallId: hallA1Id,
        startsAt: '2026-12-28T07:00:00.000Z',
        endsAt: '2026-12-28T08:00:00.000Z',
      })
      .expect(200);
    expect(publicQuote.body).toMatchObject({
      baseAmount: 200_000,
      discountAmount: 0,
      totalAmount: 200_000,
      totalMinutes: 60,
    });

    const inactiveHallQuote = await request(app.getHttpServer())
      .post('/api/public/businesses/studio-a/pricing/quote')
      .send({
        hallId: hallA2Id,
        startsAt: '2026-12-28T07:00:00.000Z',
        endsAt: '2026-12-28T08:00:00.000Z',
      })
      .expect(404);
    expect(inactiveHallQuote.body.code).toBe('HALL_NOT_FOUND');

    const foreignHallQuote = await request(app.getHttpServer())
      .post('/api/public/businesses/studio-a/pricing/quote')
      .send({
        hallId: hallB1Id,
        startsAt: '2026-12-28T07:00:00.000Z',
        endsAt: '2026-12-28T08:00:00.000Z',
      })
      .expect(404);
    expect(foreignHallQuote.body.code).toBe('HALL_NOT_FOUND');

    const unknownSlugQuote = await request(app.getHttpServer())
      .post('/api/public/businesses/unknown-studio/pricing/quote')
      .send({
        hallId: hallA1Id,
        startsAt: '2026-12-28T07:00:00.000Z',
        endsAt: '2026-12-28T08:00:00.000Z',
      })
      .expect(404);
    expect(unknownSlugQuote.body.code).toBe('BUSINESS_NOT_FOUND');

    const outsideWorkingHoursQuote = await request(app.getHttpServer())
      .post('/api/public/businesses/studio-a/pricing/quote')
      .send({
        hallId: hallA1Id,
        startsAt: '2026-12-28T18:30:00.000Z',
        endsAt: '2026-12-28T19:30:00.000Z',
      })
      .expect(422);
    expect(outsideWorkingHoursQuote.body.code).toBe('BOOKING_OUTSIDE_WORKING_HOURS');
  });
});
