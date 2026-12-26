import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import type { BusinessMemberRole } from '@booking/contracts';
import { type INestApplication, StandardSchemaValidationPipe } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ApiExceptionFilter } from '../../common/errors/api-exception.filter';
import { requestContextMiddleware } from '../../common/http/request-context.middleware';
import { createValidationExceptionFactory } from '../../common/validation/validation-exception.factory';
import type { BusinessRow, PromoCodeRow } from '../../database/schema';
import { AuthGuard } from '../auth/guards/auth.guard';
import { BusinessMemberGuard } from '../auth/guards/business-member.guard';
import { SessionService } from '../auth/session.service';
import { BusinessesRepository } from '../businesses/businesses.repository';
import { PromoCodesController } from './promo-codes.controller';
import type { CreatePromoCodeRowInput, UpdatePromoCodeRowValues } from './promo-codes.repository';
import { PromoCodesRepository } from './promo-codes.repository';
import { PromoCodesService } from './promo-codes.service';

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

class InMemoryPromoCodesRepository {
  readonly promoCodes: PromoCodeRow[] = [];

  seedPromoCode(promoCodeInput: {
    businessId: string;
    code: string;
    discountType?: PromoCodeRow['discountType'];
    discountValue?: number;
    validFrom?: Date | null;
    validTo?: Date | null;
    maxUses?: number | null;
    usedCount?: number;
    minBookingAmount?: number | null;
    isActive?: boolean;
  }): PromoCodeRow {
    const now = new Date();
    const promoCodeRow: PromoCodeRow = {
      id: randomUUID(),
      businessId: promoCodeInput.businessId,
      code: promoCodeInput.code,
      discountType: promoCodeInput.discountType ?? 'percent',
      discountValue: promoCodeInput.discountValue ?? 10,
      validFrom: promoCodeInput.validFrom ?? null,
      validTo: promoCodeInput.validTo ?? null,
      maxUses: promoCodeInput.maxUses ?? null,
      usedCount: promoCodeInput.usedCount ?? 0,
      minBookingAmount: promoCodeInput.minBookingAmount ?? null,
      isActive: promoCodeInput.isActive ?? true,
      createdAt: now,
      updatedAt: now,
    };
    this.promoCodes.push(promoCodeRow);
    return promoCodeRow;
  }

  async listByBusiness(businessId: string): Promise<PromoCodeRow[]> {
    return this.promoCodes
      .filter((promoCode) => promoCode.businessId === businessId)
      .sort(
        (leftPromoCode, rightPromoCode) =>
          rightPromoCode.createdAt.getTime() - leftPromoCode.createdAt.getTime() ||
          leftPromoCode.code.localeCompare(rightPromoCode.code),
      );
  }

  async findById(businessId: string, promoCodeId: string): Promise<PromoCodeRow | undefined> {
    return this.promoCodes.find(
      (promoCode) => promoCode.businessId === businessId && promoCode.id === promoCodeId,
    );
  }

  async findByCode(businessId: string, normalizedCode: string): Promise<PromoCodeRow | undefined> {
    return this.promoCodes.find(
      (promoCode) => promoCode.businessId === businessId && promoCode.code === normalizedCode,
    );
  }

  async create(promoCodeInput: CreatePromoCodeRowInput): Promise<PromoCodeRow> {
    const now = new Date();
    const promoCodeRow: PromoCodeRow = {
      id: randomUUID(),
      ...promoCodeInput,
      usedCount: 0,
      createdAt: now,
      updatedAt: now,
    };
    this.promoCodes.push(promoCodeRow);
    return promoCodeRow;
  }

  async updateById(
    businessId: string,
    promoCodeId: string,
    promoCodeValues: UpdatePromoCodeRowValues,
  ): Promise<PromoCodeRow | undefined> {
    const promoCodeIndex = this.promoCodes.findIndex(
      (promoCode) => promoCode.businessId === businessId && promoCode.id === promoCodeId,
    );
    const existingPromoCode = this.promoCodes[promoCodeIndex];
    if (existingPromoCode === undefined) {
      return undefined;
    }
    const updatedPromoCode: PromoCodeRow = {
      ...existingPromoCode,
      ...promoCodeValues,
      updatedAt: new Date(),
    };
    this.promoCodes[promoCodeIndex] = updatedPromoCode;
    return updatedPromoCode;
  }
}

describe('Promo codes HTTP flow', () => {
  let app: INestApplication;
  let businessesRepository: InMemoryBusinessesRepository;
  let promoCodesRepository: InMemoryPromoCodesRepository;
  let sessionService: SessionService;

  let businessAId: string;
  let businessBId: string;
  let ownerUserId: string;
  let adminUserId: string;
  let strangerUserId: string;
  let ownerCookie: string;
  let adminCookie: string;
  let strangerCookie: string;

  beforeAll(async () => {
    businessesRepository = new InMemoryBusinessesRepository();
    promoCodesRepository = new InMemoryPromoCodesRepository();

    const moduleRef = await Test.createTestingModule({
      imports: [
        JwtModule.register({
          secret: testSessionSecret,
          signOptions: { expiresIn: '30d' },
        }),
      ],
      controllers: [PromoCodesController],
      providers: [
        PromoCodesService,
        BusinessMemberGuard,
        SessionService,
        { provide: BusinessesRepository, useValue: businessesRepository },
        { provide: PromoCodesRepository, useValue: promoCodesRepository },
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
  });

  beforeEach(async () => {
    businessesRepository.businesses.length = 0;
    businessesRepository.memberships.length = 0;
    promoCodesRepository.promoCodes.length = 0;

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
      ownerUserId: strangerUserId,
    });
    businessBId = businessB.id;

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

  function promoPath(businessId: string = businessAId): string {
    return `/api/businesses/${businessId}/promo-codes`;
  }

  it('requires a session and tenant membership; both owner and admin manage promo codes', async () => {
    await request(app.getHttpServer()).get(promoPath()).expect(401);

    await request(app.getHttpServer())
      .get(promoPath())
      .set('Cookie', strangerCookie)
      .expect(404)
      .expect((strangerResponse) => {
        expect(strangerResponse.body.code).toBe('BUSINESS_NOT_FOUND');
      });

    const adminCreateResponse = await request(app.getHttpServer())
      .post(promoPath())
      .set('Cookie', adminCookie)
      .send({ code: 'ADMIN10', discountType: 'percent', discountValue: 10 })
      .expect(201);
    expect(adminCreateResponse.body).toMatchObject({
      businessId: businessAId,
      code: 'ADMIN10',
      isActive: true,
      usedCount: 0,
    });

    const foreignBusinessPromo = promoCodesRepository.seedPromoCode({
      businessId: businessBId,
      code: 'FOREIGN10',
    });
    await request(app.getHttpServer())
      .get(promoPath())
      .set('Cookie', ownerCookie)
      .expect(200)
      .expect((listResponse) => {
        expect(listResponse.body).toHaveLength(1);
        expect(listResponse.body[0].code).toBe('ADMIN10');
      });
    await request(app.getHttpServer())
      .patch(`${promoPath()}/${foreignBusinessPromo.id}`)
      .set('Cookie', ownerCookie)
      .send({ isActive: false })
      .expect(422)
      .expect((foreignResponse) => {
        expect(foreignResponse.body.code).toBe('PROMO_CODE_NOT_FOUND');
      });
    await request(app.getHttpServer())
      .patch(`${promoPath()}/not-a-uuid`)
      .set('Cookie', ownerCookie)
      .send({ isActive: false })
      .expect(422)
      .expect((malformedResponse) => {
        expect(malformedResponse.body.code).toBe('PROMO_CODE_NOT_FOUND');
      });
    await request(app.getHttpServer())
      .delete(`${promoPath()}/${foreignBusinessPromo.id}`)
      .set('Cookie', ownerCookie)
      .expect(422)
      .expect((foreignDeleteResponse) => {
        expect(foreignDeleteResponse.body.code).toBe('PROMO_CODE_NOT_FOUND');
      });
  });

  it('creates a promo code with normalized unique code and defaults', async () => {
    const createResponse = await request(app.getHttpServer())
      .post(promoPath())
      .set('Cookie', ownerCookie)
      .send({ code: '  newyear ', discountType: 'percent', discountValue: 15 })
      .expect(201);
    expect(createResponse.body).toEqual({
      id: expect.any(String),
      businessId: businessAId,
      code: 'NEWYEAR',
      discountType: 'percent',
      discountValue: 15,
      validFrom: null,
      validTo: null,
      maxUses: null,
      usedCount: 0,
      minBookingAmount: null,
      isActive: true,
      createdAt: expect.any(String),
      updatedAt: expect.any(String),
    });

    const duplicateResponse = await request(app.getHttpServer())
      .post(promoPath())
      .set('Cookie', ownerCookie)
      .send({ code: 'newyear', discountType: 'fixed', discountValue: 50_000 })
      .expect(409);
    expect(duplicateResponse.body.code).toBe('PROMO_CODE_TAKEN');
    expect(duplicateResponse.body.details).toMatchObject({ code: 'NEWYEAR' });

    // The same code is allowed in another business.
    await request(app.getHttpServer())
      .post(promoPath(businessBId))
      .set('Cookie', strangerCookie)
      .send({ code: 'NEWYEAR', discountType: 'fixed', discountValue: 50_000 })
      .expect(201);

    const fullCreateResponse = await request(app.getHttpServer())
      .post(promoPath())
      .set('Cookie', ownerCookie)
      .send({
        code: 'FULL',
        discountType: 'fixed',
        discountValue: 30_000,
        validFrom: '2026-12-01T00:00:00.000Z',
        validTo: '2027-01-01T00:00:00.000Z',
        maxUses: 50,
        minBookingAmount: 150_000,
        isActive: false,
      })
      .expect(201);
    expect(fullCreateResponse.body).toMatchObject({
      code: 'FULL',
      discountType: 'fixed',
      discountValue: 30_000,
      validFrom: '2026-12-01T00:00:00.000Z',
      validTo: '2027-01-01T00:00:00.000Z',
      maxUses: 50,
      usedCount: 0,
      minBookingAmount: 150_000,
      isActive: false,
    });

    const listResponse = await request(app.getHttpServer())
      .get(promoPath())
      .set('Cookie', ownerCookie)
      .expect(200);
    expect(listResponse.body).toHaveLength(2);
    expect(listResponse.body.map((promoCode: { code: string }) => promoCode.code)).toEqual(
      expect.arrayContaining(['NEWYEAR', 'FULL']),
    );
  });

  it('validates promo code fields on create', async () => {
    const invalidBodies = [
      { code: 'X', discountType: 'percent', discountValue: 10 },
      { code: 'bad code!', discountType: 'percent', discountValue: 10 },
      { code: 'P101', discountType: 'percent', discountValue: 101 },
      { code: 'P0', discountType: 'percent', discountValue: 0 },
      { code: 'F0', discountType: 'fixed', discountValue: 0 },
      { code: 'M0', discountType: 'fixed', discountValue: 100, maxUses: 0 },
      { code: 'NEG', discountType: 'fixed', discountValue: 100, minBookingAmount: -1 },
      {
        code: 'DATES',
        discountType: 'percent',
        discountValue: 10,
        validFrom: '2026-12-26T00:00:00.000Z',
        validTo: '2026-12-26T00:00:00.000Z',
      },
    ];
    for (const invalidBody of invalidBodies) {
      const invalidResponse = await request(app.getHttpServer())
        .post(promoPath())
        .set('Cookie', ownerCookie)
        .send(invalidBody)
        .expect(400);
      expect(invalidResponse.body.code, invalidBody.code).toBe('VALIDATION_FAILED');
    }
    expect(promoCodesRepository.promoCodes).toHaveLength(0);
  });

  it('updates a promo code with merged definition validation and duplicate code check', async () => {
    const percentPromo = promoCodesRepository.seedPromoCode({
      businessId: businessAId,
      code: 'PERCENT',
      discountType: 'percent',
      discountValue: 15,
      validFrom: new Date('2027-01-01T00:00:00.000Z'),
      usedCount: 3,
      maxUses: 10,
    });
    const otherPromo = promoCodesRepository.seedPromoCode({
      businessId: businessAId,
      code: 'OTHER',
      discountType: 'fixed',
      discountValue: 5_000,
    });

    // Changing only discountValue of a percent promo to 150 fails the merged validation.
    const invalidPercentResponse = await request(app.getHttpServer())
      .patch(`${promoPath()}/${percentPromo.id}`)
      .set('Cookie', ownerCookie)
      .send({ discountValue: 150 })
      .expect(422);
    expect(invalidPercentResponse.body.code).toBe('PROMO_CODE_INVALID');

    // Changing only validTo before the stored validFrom also fails the merged validation.
    const invalidWindowResponse = await request(app.getHttpServer())
      .patch(`${promoPath()}/${percentPromo.id}`)
      .set('Cookie', ownerCookie)
      .send({ validTo: '2026-12-01T00:00:00.000Z' })
      .expect(422);
    expect(invalidWindowResponse.body.code).toBe('PROMO_CODE_INVALID');

    const duplicateCodeResponse = await request(app.getHttpServer())
      .patch(`${promoPath()}/${percentPromo.id}`)
      .set('Cookie', ownerCookie)
      .send({ code: 'other' })
      .expect(409);
    expect(duplicateCodeResponse.body.code).toBe('PROMO_CODE_TAKEN');

    // Updating to its own code is not a duplicate; usage counters are never edited through PATCH.
    const updatedResponse = await request(app.getHttpServer())
      .patch(`${promoPath()}/${percentPromo.id}`)
      .set('Cookie', ownerCookie)
      .send({
        code: 'percent',
        discountType: 'fixed',
        discountValue: 25_000,
        validFrom: null,
        validTo: '2027-02-01T00:00:00.000Z',
        maxUses: null,
        minBookingAmount: 100_000,
        isActive: false,
        usedCount: 999,
      })
      .expect(200);
    expect(updatedResponse.body).toMatchObject({
      id: percentPromo.id,
      code: 'PERCENT',
      discountType: 'fixed',
      discountValue: 25_000,
      validFrom: null,
      validTo: '2027-02-01T00:00:00.000Z',
      maxUses: null,
      usedCount: 3,
      minBookingAmount: 100_000,
      isActive: false,
    });

    const foreignUpdateResponse = await request(app.getHttpServer())
      .patch(`${promoPath(businessBId)}/${otherPromo.id}`)
      .set('Cookie', strangerCookie)
      .send({ isActive: false })
      .expect(422);
    expect(foreignUpdateResponse.body.code).toBe('PROMO_CODE_NOT_FOUND');
  });

  it('soft-deactivates a promo code on DELETE and keeps the row and usage history', async () => {
    const promoCode = promoCodesRepository.seedPromoCode({
      businessId: businessAId,
      code: 'SOFT',
      usedCount: 4,
      maxUses: 10,
    });

    await request(app.getHttpServer())
      .delete(`${promoPath()}/${promoCode.id}`)
      .set('Cookie', adminCookie)
      .expect(204);
    expect(promoCodesRepository.promoCodes).toHaveLength(1);
    expect(promoCodesRepository.promoCodes[0]).toMatchObject({
      id: promoCode.id,
      code: 'SOFT',
      isActive: false,
      usedCount: 4,
    });

    // Repeated deactivation is idempotent.
    await request(app.getHttpServer())
      .delete(`${promoPath()}/${promoCode.id}`)
      .set('Cookie', adminCookie)
      .expect(204);

    const reactivatedResponse = await request(app.getHttpServer())
      .patch(`${promoPath()}/${promoCode.id}`)
      .set('Cookie', ownerCookie)
      .send({ isActive: true })
      .expect(200);
    expect(reactivatedResponse.body).toMatchObject({ isActive: true, usedCount: 4 });

    const missingDeleteResponse = await request(app.getHttpServer())
      .delete(`${promoPath()}/${randomUUID()}`)
      .set('Cookie', ownerCookie)
      .expect(422);
    expect(missingDeleteResponse.body.code).toBe('PROMO_CODE_NOT_FOUND');
  });
});
