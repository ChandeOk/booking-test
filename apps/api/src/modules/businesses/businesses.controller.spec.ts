import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import type { BusinessMemberRole, BusinessMembership } from '@booking/contracts';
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
import type { BusinessRow } from '../../database/schema';
import { AuthGuard } from '../auth/guards/auth.guard';
import { BusinessMemberGuard } from '../auth/guards/business-member.guard';
import { SessionService } from '../auth/session.service';
import { BusinessesController } from './businesses.controller';
import type { BusinessPatch, MemberBusinessRow } from './businesses.repository';
import { BusinessesRepository } from './businesses.repository';
import { BusinessesService } from './businesses.service';
import { BusinessOwnerGuard } from './guards/business-owner.guard';

const testSessionSecret = 'test-session-secret-with-32-characters!!';

class InMemoryBusinessesRepository {
  readonly businesses: BusinessRow[] = [];
  readonly memberships: { businessId: string; userId: string; role: BusinessMemberRole }[] = [];

  seedBusiness(businessInput: {
    name: string;
    slug: string;
    ownerUserId: string;
    timezone?: string;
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

  async listMembershipsForUser(userId: string): Promise<BusinessMembership[]> {
    return this.memberships
      .filter((membership) => membership.userId === userId)
      .map((membership) => ({
        businessId: membership.businessId,
        businessName:
          this.businesses.find((business) => business.id === membership.businessId)?.name ?? '',
        role: membership.role,
      }));
  }

  async listMemberBusinesses(userId: string): Promise<MemberBusinessRow[]> {
    return this.memberships
      .filter((membership) => membership.userId === userId)
      .map((membership) => {
        const business = this.businesses.find(
          (candidate) => candidate.id === membership.businessId,
        );
        if (business === undefined) {
          throw new Error('Membership references a missing business');
        }
        return { ...business, role: membership.role };
      })
      .sort((leftBusiness, rightBusiness) => leftBusiness.name.localeCompare(rightBusiness.name));
  }

  async createWithOwner(businessInput: {
    name: string;
    slug: string;
    timezone: string;
    ownerUserId: string;
  }): Promise<BusinessRow> {
    if (this.businesses.some((business) => business.slug === businessInput.slug)) {
      throw new DomainError('BUSINESS_SLUG_TAKEN', 'Business slug is already taken');
    }
    const now = new Date();
    const createdBusiness: BusinessRow = {
      id: randomUUID(),
      name: businessInput.name,
      slug: businessInput.slug,
      timezone: businessInput.timezone,
      ownerUserId: businessInput.ownerUserId,
      createdAt: now,
      updatedAt: now,
    };
    this.businesses.push(createdBusiness);
    this.memberships.push({
      businessId: createdBusiness.id,
      userId: businessInput.ownerUserId,
      role: 'owner',
    });
    return createdBusiness;
  }

  async updateById(
    businessId: string,
    businessPatch: BusinessPatch,
  ): Promise<BusinessRow | undefined> {
    const businessIndex = this.businesses.findIndex((business) => business.id === businessId);
    const existingBusiness = this.businesses[businessIndex];
    if (existingBusiness === undefined) {
      return undefined;
    }
    if (
      businessPatch.slug !== undefined &&
      this.businesses.some(
        (business) => business.slug === businessPatch.slug && business.id !== businessId,
      )
    ) {
      throw new DomainError('BUSINESS_SLUG_TAKEN', 'Business slug is already taken');
    }
    const updatedBusiness: BusinessRow = {
      ...existingBusiness,
      name: businessPatch.name ?? existingBusiness.name,
      slug: businessPatch.slug ?? existingBusiness.slug,
      timezone: businessPatch.timezone ?? existingBusiness.timezone,
      updatedAt: new Date(),
    };
    this.businesses[businessIndex] = updatedBusiness;
    return updatedBusiness;
  }
}

describe('Businesses HTTP flow', () => {
  let app: INestApplication;
  let repository: InMemoryBusinessesRepository;
  let sessionService: SessionService;

  beforeAll(async () => {
    repository = new InMemoryBusinessesRepository();

    const moduleRef = await Test.createTestingModule({
      imports: [
        JwtModule.register({
          secret: testSessionSecret,
          signOptions: { expiresIn: '30d' },
        }),
      ],
      controllers: [BusinessesController],
      providers: [
        BusinessesService,
        BusinessOwnerGuard,
        BusinessMemberGuard,
        SessionService,
        { provide: BusinessesRepository, useValue: repository },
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

  beforeEach(() => {
    repository.businesses.length = 0;
    repository.memberships.length = 0;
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

  it('requires a session for business endpoints', async () => {
    const response = await request(app.getHttpServer()).get('/api/businesses/mine').expect(401);

    expect(response.body.code).toBe('UNAUTHORIZED');
  });

  it('creates a business with an owner membership and normalizes name and slug', async () => {
    const ownerUserId = randomUUID();
    const cookie = await signIn(ownerUserId);

    const createResponse = await request(app.getHttpServer())
      .post('/api/businesses')
      .set('Cookie', cookie)
      .send({ name: '  Зал Победы  ', slug: '  ZAL-POBEDY ', extraField: 'ignored' })
      .expect(201);

    expect(createResponse.body).toEqual({
      id: expect.any(String),
      name: 'Зал Победы',
      slug: 'zal-pobedy',
      timezone: 'Europe/Moscow',
      createdAt: expect.any(String),
      updatedAt: expect.any(String),
    });
    expect(repository.memberships).toEqual([
      { businessId: createResponse.body.id, userId: ownerUserId, role: 'owner' },
    ]);
    expect(createResponse.body).not.toHaveProperty('extraField');
  });

  it('rejects a slug already taken by another business with BUSINESS_SLUG_TAKEN', async () => {
    repository.seedBusiness({
      name: 'Demo Studio',
      slug: 'demo-studio',
      ownerUserId: randomUUID(),
    });
    const cookie = await signIn(randomUUID());

    const conflictResponse = await request(app.getHttpServer())
      .post('/api/businesses')
      .set('Cookie', cookie)
      .send({ name: 'Другая студия', slug: 'demo-studio' })
      .expect(409);

    expect(conflictResponse.body.code).toBe('BUSINESS_SLUG_TAKEN');
    expect(repository.businesses).toHaveLength(1);
    expect(repository.memberships).toHaveLength(1);
  });

  it('rejects reserved and malformed slugs with VALIDATION_FAILED', async () => {
    const cookie = await signIn(randomUUID());

    const reservedResponse = await request(app.getHttpServer())
      .post('/api/businesses')
      .set('Cookie', cookie)
      .send({ name: 'Админка', slug: 'admin' })
      .expect(400);
    expect(reservedResponse.body.code).toBe('VALIDATION_FAILED');
    expect(reservedResponse.body.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ path: 'slug' })]),
    );

    const malformedResponse = await request(app.getHttpServer())
      .post('/api/businesses')
      .set('Cookie', cookie)
      .send({ name: 'Студия', slug: 'ab', timezone: 'Mars/Olympus' })
      .expect(400);
    expect(malformedResponse.body.code).toBe('VALIDATION_FAILED');
    expect(malformedResponse.body.details.map((issue: { path: string }) => issue.path)).toEqual(
      expect.arrayContaining(['slug', 'timezone']),
    );
  });

  it('lists own businesses with roles ordered by name', async () => {
    const userId = randomUUID();
    const cookie = await signIn(userId);
    const betaBusiness = repository.seedBusiness({
      name: 'Beta Hall',
      slug: 'beta-hall',
      ownerUserId: randomUUID(),
    });
    repository.addMember(betaBusiness.id, userId, 'admin');
    repository.seedBusiness({ name: 'Alpha Studio', slug: 'alpha-studio', ownerUserId: userId });
    repository.seedBusiness({
      name: 'Other Studio',
      slug: 'other-studio',
      ownerUserId: randomUUID(),
    });

    const listResponse = await request(app.getHttpServer())
      .get('/api/businesses/mine')
      .set('Cookie', cookie)
      .expect(200);

    expect(listResponse.body).toHaveLength(2);
    expect(listResponse.body.map((business: { name: string }) => business.name)).toEqual([
      'Alpha Studio',
      'Beta Hall',
    ]);
    expect(
      listResponse.body.map((business: { slug: string; role: string }) => [
        business.slug,
        business.role,
      ]),
    ).toEqual([
      ['alpha-studio', 'owner'],
      ['beta-hall', 'admin'],
    ]);
  });

  it('checks slug availability and excludes the own business in settings', async () => {
    const cookie = await signIn(randomUUID());
    const existingBusiness = repository.seedBusiness({
      name: 'Demo Studio',
      slug: 'demo-studio',
      ownerUserId: randomUUID(),
    });

    const takenResponse = await request(app.getHttpServer())
      .get('/api/businesses/slug-available?slug=demo-studio')
      .set('Cookie', cookie)
      .expect(200);
    expect(takenResponse.body).toEqual({ slug: 'demo-studio', available: false });

    const freeResponse = await request(app.getHttpServer())
      .get('/api/businesses/slug-available?slug=free-studio')
      .set('Cookie', cookie)
      .expect(200);
    expect(freeResponse.body).toEqual({ slug: 'free-studio', available: true });

    const ownSlugResponse = await request(app.getHttpServer())
      .get(
        `/api/businesses/slug-available?slug=demo-studio&excludeBusinessId=${existingBusiness.id}`,
      )
      .set('Cookie', cookie)
      .expect(200);
    expect(ownSlugResponse.body).toEqual({ slug: 'demo-studio', available: true });

    const reservedResponse = await request(app.getHttpServer())
      .get('/api/businesses/slug-available?slug=onboarding')
      .set('Cookie', cookie)
      .expect(400);
    expect(reservedResponse.body.code).toBe('VALIDATION_FAILED');
  });

  it('returns a business to members and hides it behind BUSINESS_NOT_FOUND from strangers', async () => {
    const ownerUserId = randomUUID();
    const memberUserId = randomUUID();
    const strangerUserId = randomUUID();
    const ownerBusiness = repository.seedBusiness({
      name: 'Owner Studio',
      slug: 'owner-studio',
      ownerUserId,
    });
    repository.addMember(ownerBusiness.id, memberUserId, 'admin');

    const ownerResponse = await request(app.getHttpServer())
      .get(`/api/businesses/${ownerBusiness.id}`)
      .set('Cookie', await signIn(ownerUserId))
      .expect(200);
    expect(ownerResponse.body.id).toBe(ownerBusiness.id);

    await request(app.getHttpServer())
      .get(`/api/businesses/${ownerBusiness.id}`)
      .set('Cookie', await signIn(strangerUserId))
      .expect(404)
      .expect((strangerResponse) => {
        expect(strangerResponse.body.code).toBe('BUSINESS_NOT_FOUND');
      });

    await request(app.getHttpServer())
      .get('/api/businesses/not-a-uuid')
      .set('Cookie', await signIn(ownerUserId))
      .expect(404)
      .expect((malformedResponse) => {
        expect(malformedResponse.body.code).toBe('BUSINESS_NOT_FOUND');
      });
  });

  it('allows only the owner to update business settings', async () => {
    const ownerUserId = randomUUID();
    const adminUserId = randomUUID();
    const strangerUserId = randomUUID();
    const ownerBusiness = repository.seedBusiness({
      name: 'Owner Studio',
      slug: 'owner-studio',
      ownerUserId,
    });
    repository.addMember(ownerBusiness.id, adminUserId, 'admin');
    repository.seedBusiness({
      name: 'Taken Studio',
      slug: 'taken-studio',
      ownerUserId: randomUUID(),
    });

    const adminResponse = await request(app.getHttpServer())
      .patch(`/api/businesses/${ownerBusiness.id}`)
      .set('Cookie', await signIn(adminUserId))
      .send({ name: 'Новое имя' })
      .expect(403);
    expect(adminResponse.body.code).toBe('FORBIDDEN');

    await request(app.getHttpServer())
      .patch(`/api/businesses/${ownerBusiness.id}`)
      .set('Cookie', await signIn(strangerUserId))
      .send({ name: 'Новое имя' })
      .expect(404)
      .expect((strangerResponse) => {
        expect(strangerResponse.body.code).toBe('BUSINESS_NOT_FOUND');
      });

    const ownerResponse = await request(app.getHttpServer())
      .patch(`/api/businesses/${ownerBusiness.id}`)
      .set('Cookie', await signIn(ownerUserId))
      .send({ name: 'Новое имя', slug: 'new-studio', timezone: 'Asia/Yekaterinburg' })
      .expect(200);
    expect(ownerResponse.body).toMatchObject({
      id: ownerBusiness.id,
      name: 'Новое имя',
      slug: 'new-studio',
      timezone: 'Asia/Yekaterinburg',
    });

    const conflictResponse = await request(app.getHttpServer())
      .patch(`/api/businesses/${ownerBusiness.id}`)
      .set('Cookie', await signIn(ownerUserId))
      .send({ slug: 'taken-studio' })
      .expect(409);
    expect(conflictResponse.body.code).toBe('BUSINESS_SLUG_TAKEN');

    const unchangedSlugResponse = await request(app.getHttpServer())
      .patch(`/api/businesses/${ownerBusiness.id}`)
      .set('Cookie', await signIn(ownerUserId))
      .send({ slug: 'new-studio', name: 'Ещё имя' })
      .expect(200);
    expect(unchangedSlugResponse.body.slug).toBe('new-studio');
    expect(unchangedSlugResponse.body.name).toBe('Ещё имя');
  });
});
