import 'reflect-metadata';
import { createHash, randomUUID } from 'node:crypto';
import type { BusinessMemberRole, WebhookEventType } from '@booking/contracts';
import { type INestApplication, StandardSchemaValidationPipe } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ApiExceptionFilter } from '../../common/errors/api-exception.filter';
import { requestContextMiddleware } from '../../common/http/request-context.middleware';
import { createValidationExceptionFactory } from '../../common/validation/validation-exception.factory';
import type {
  ApiKeyRow,
  BusinessRow,
  WebhookDeliveryRow,
  WebhookEndpointRow,
} from '../../database/schema';
import { AuthGuard } from '../auth/guards/auth.guard';
import { BusinessMemberGuard } from '../auth/guards/business-member.guard';
import { SessionService } from '../auth/session.service';
import { BusinessesRepository } from '../businesses/businesses.repository';
import { ApiKeysController } from './api-keys.controller';
import type { CreateApiKeyRowInput } from './api-keys.repository';
import { ApiKeysRepository } from './api-keys.repository';
import { ApiKeysService } from './api-keys.service';
import { WebhookDeliveriesController } from './webhook-deliveries.controller';
import {
  WebhookDeliveriesRepository,
  type WebhookDeliveryFilter,
} from './webhook-deliveries.repository';
import { WebhookDeliveriesService } from './webhook-deliveries.service';
import { WebhookEndpointsController } from './webhook-endpoints.controller';
import type {
  CreateWebhookEndpointRowInput,
  UpdateWebhookEndpointRowValues,
} from './webhook-endpoints.repository';
import { WebhookEndpointsRepository } from './webhook-endpoints.repository';
import { WebhookEndpointsService } from './webhook-endpoints.service';

const testSessionSecret = 'test-session-secret-with-32-characters!!';

class InMemoryBusinessesRepository {
  readonly businesses: BusinessRow[] = [];
  readonly memberships: { businessId: string; userId: string; role: BusinessMemberRole }[] = [];

  addBusiness(businessInput: { name: string; slug: string; ownerUserId: string }): BusinessRow {
    const now = new Date();
    const businessRow: BusinessRow = {
      id: randomUUID(),
      name: businessInput.name,
      slug: businessInput.slug,
      timezone: 'Europe/Moscow',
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

class InMemoryWebhookEndpointsRepository {
  readonly endpoints: WebhookEndpointRow[] = [];

  seedEndpoint(endpointInput: {
    businessId: string;
    url?: string;
    secret?: string;
    events?: WebhookEventType[];
    isActive?: boolean;
  }): WebhookEndpointRow {
    const now = new Date();
    const endpointRow: WebhookEndpointRow = {
      id: randomUUID(),
      businessId: endpointInput.businessId,
      url: endpointInput.url ?? 'http://mock-external:3003/webhooks/booking',
      secret: endpointInput.secret ?? 'whsec_seeded_secret',
      events: endpointInput.events ?? ['booking.created', 'booking.updated', 'booking.cancelled'],
      isActive: endpointInput.isActive ?? true,
      createdAt: now,
      updatedAt: now,
    };
    this.endpoints.push(endpointRow);
    return endpointRow;
  }

  async listByBusiness(businessId: string): Promise<WebhookEndpointRow[]> {
    return this.endpoints
      .filter((endpoint) => endpoint.businessId === businessId)
      .sort(
        (leftEndpoint, rightEndpoint) =>
          rightEndpoint.createdAt.getTime() - leftEndpoint.createdAt.getTime() ||
          leftEndpoint.id.localeCompare(rightEndpoint.id),
      );
  }

  async findById(businessId: string, endpointId: string): Promise<WebhookEndpointRow | undefined> {
    return this.endpoints.find(
      (endpoint) => endpoint.businessId === businessId && endpoint.id === endpointId,
    );
  }

  async create(endpointInput: CreateWebhookEndpointRowInput): Promise<WebhookEndpointRow> {
    const now = new Date();
    const endpointRow: WebhookEndpointRow = {
      id: randomUUID(),
      ...endpointInput,
      createdAt: now,
      updatedAt: now,
    };
    this.endpoints.push(endpointRow);
    return endpointRow;
  }

  async updateById(
    businessId: string,
    endpointId: string,
    endpointValues: UpdateWebhookEndpointRowValues,
  ): Promise<WebhookEndpointRow | undefined> {
    const endpointIndex = this.endpoints.findIndex(
      (endpoint) => endpoint.businessId === businessId && endpoint.id === endpointId,
    );
    const existingEndpoint = this.endpoints[endpointIndex];
    if (existingEndpoint === undefined) {
      return undefined;
    }
    const updatedEndpoint: WebhookEndpointRow = {
      ...existingEndpoint,
      url: endpointValues.url ?? existingEndpoint.url,
      events: endpointValues.events ?? existingEndpoint.events,
      isActive: endpointValues.isActive ?? existingEndpoint.isActive,
      secret: endpointValues.secret ?? existingEndpoint.secret,
      updatedAt: new Date(),
    };
    this.endpoints[endpointIndex] = updatedEndpoint;
    return updatedEndpoint;
  }
}

class InMemoryWebhookDeliveriesRepository {
  readonly deliveries: WebhookDeliveryRow[] = [];
  private deliverySequence = 0;

  seedDelivery(deliveryInput: {
    businessId: string;
    endpointId: string;
    eventType?: WebhookEventType;
    status?: WebhookDeliveryRow['status'];
    attempts?: number;
    lastResponseStatus?: number | null;
    lastError?: string | null;
    createdAt?: Date;
  }): WebhookDeliveryRow {
    this.deliverySequence += 1;
    const createdAt = deliveryInput.createdAt ?? new Date(Date.now() + this.deliverySequence);
    const deliveryRow: WebhookDeliveryRow = {
      id: randomUUID(),
      endpointId: deliveryInput.endpointId,
      businessId: deliveryInput.businessId,
      eventId: randomUUID(),
      eventType: deliveryInput.eventType ?? 'booking.created',
      payload: { id: randomUUID(), type: deliveryInput.eventType ?? 'booking.created' },
      status: deliveryInput.status ?? 'pending',
      attempts: deliveryInput.attempts ?? 0,
      nextAttemptAt: createdAt,
      lastResponseStatus: deliveryInput.lastResponseStatus ?? null,
      lastError: deliveryInput.lastError ?? null,
      deliveredAt: deliveryInput.status === 'delivered' ? createdAt : null,
      createdAt,
      updatedAt: createdAt,
    };
    this.deliveries.push(deliveryRow);
    return deliveryRow;
  }

  async listByBusiness(
    businessId: string,
    deliveryFilter: WebhookDeliveryFilter,
  ): Promise<WebhookDeliveryRow[]> {
    return this.deliveries
      .filter(
        (delivery) =>
          delivery.businessId === businessId &&
          (deliveryFilter.status === undefined || delivery.status === deliveryFilter.status) &&
          (deliveryFilter.eventType === undefined ||
            delivery.eventType === deliveryFilter.eventType),
      )
      .sort(
        (leftDelivery, rightDelivery) =>
          rightDelivery.createdAt.getTime() - leftDelivery.createdAt.getTime() ||
          rightDelivery.id.localeCompare(leftDelivery.id),
      );
  }

  async findById(businessId: string, deliveryId: string): Promise<WebhookDeliveryRow | undefined> {
    return this.deliveries.find(
      (delivery) => delivery.businessId === businessId && delivery.id === deliveryId,
    );
  }

  async resetFailedForRetry(
    businessId: string,
    deliveryId: string,
    retryAt: Date,
  ): Promise<WebhookDeliveryRow | undefined> {
    const deliveryIndex = this.deliveries.findIndex(
      (delivery) =>
        delivery.businessId === businessId &&
        delivery.id === deliveryId &&
        delivery.status === 'failed',
    );
    const existingDelivery = this.deliveries[deliveryIndex];
    if (existingDelivery === undefined) {
      return undefined;
    }
    const resetDelivery: WebhookDeliveryRow = {
      ...existingDelivery,
      status: 'pending',
      attempts: 0,
      nextAttemptAt: retryAt,
      updatedAt: retryAt,
    };
    this.deliveries[deliveryIndex] = resetDelivery;
    return resetDelivery;
  }
}

class InMemoryApiKeysRepository {
  readonly apiKeys: ApiKeyRow[] = [];

  seedApiKey(apiKeyInput: {
    businessId: string;
    name?: string;
    secret?: string;
    revokedAt?: Date | null;
  }): ApiKeyRow {
    const now = new Date();
    const secret = apiKeyInput.secret ?? `hb_live_seeded_${randomUUID()}`;
    const apiKeyRow: ApiKeyRow = {
      id: randomUUID(),
      businessId: apiKeyInput.businessId,
      name: apiKeyInput.name ?? 'Seeded key',
      keyPrefix: secret.slice(0, 12),
      keyHash: createHash('sha256').update(secret).digest('hex'),
      lastUsedAt: null,
      revokedAt: apiKeyInput.revokedAt ?? null,
      createdAt: now,
    };
    this.apiKeys.push(apiKeyRow);
    return apiKeyRow;
  }

  async listByBusiness(businessId: string): Promise<ApiKeyRow[]> {
    return this.apiKeys
      .filter((apiKey) => apiKey.businessId === businessId)
      .sort(
        (leftKey, rightKey) =>
          rightKey.createdAt.getTime() - leftKey.createdAt.getTime() ||
          leftKey.id.localeCompare(rightKey.id),
      );
  }

  async findById(businessId: string, apiKeyId: string): Promise<ApiKeyRow | undefined> {
    return this.apiKeys.find(
      (apiKey) => apiKey.businessId === businessId && apiKey.id === apiKeyId,
    );
  }

  async findByKeyHash(keyHash: string): Promise<ApiKeyRow | undefined> {
    return this.apiKeys.find((apiKey) => apiKey.keyHash === keyHash);
  }

  async create(apiKeyInput: CreateApiKeyRowInput): Promise<ApiKeyRow> {
    const apiKeyRow: ApiKeyRow = {
      id: randomUUID(),
      ...apiKeyInput,
      lastUsedAt: null,
      revokedAt: null,
      createdAt: new Date(),
    };
    this.apiKeys.push(apiKeyRow);
    return apiKeyRow;
  }

  async revokeById(
    businessId: string,
    apiKeyId: string,
    revokedAt: Date,
  ): Promise<ApiKeyRow | undefined> {
    const apiKeyIndex = this.apiKeys.findIndex(
      (apiKey) =>
        apiKey.businessId === businessId && apiKey.id === apiKeyId && apiKey.revokedAt === null,
    );
    const existingApiKey = this.apiKeys[apiKeyIndex];
    if (existingApiKey === undefined) {
      return undefined;
    }
    const revokedKey: ApiKeyRow = { ...existingApiKey, revokedAt };
    this.apiKeys[apiKeyIndex] = revokedKey;
    return revokedKey;
  }

  async touchLastUsedAt(apiKeyId: string, usedAt: Date): Promise<void> {
    const apiKeyIndex = this.apiKeys.findIndex((apiKey) => apiKey.id === apiKeyId);
    const existingApiKey = this.apiKeys[apiKeyIndex];
    if (existingApiKey !== undefined) {
      this.apiKeys[apiKeyIndex] = { ...existingApiKey, lastUsedAt: usedAt };
    }
  }
}

describe('Integrations admin HTTP flow', () => {
  let app: INestApplication;
  let businessesRepository: InMemoryBusinessesRepository;
  let endpointsRepository: InMemoryWebhookEndpointsRepository;
  let deliveriesRepository: InMemoryWebhookDeliveriesRepository;
  let apiKeysRepository: InMemoryApiKeysRepository;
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
    endpointsRepository = new InMemoryWebhookEndpointsRepository();
    deliveriesRepository = new InMemoryWebhookDeliveriesRepository();
    apiKeysRepository = new InMemoryApiKeysRepository();

    const moduleRef = await Test.createTestingModule({
      imports: [
        JwtModule.register({
          secret: testSessionSecret,
          signOptions: { expiresIn: '30d' },
        }),
      ],
      controllers: [WebhookEndpointsController, WebhookDeliveriesController, ApiKeysController],
      providers: [
        WebhookEndpointsService,
        WebhookDeliveriesService,
        ApiKeysService,
        BusinessMemberGuard,
        SessionService,
        { provide: BusinessesRepository, useValue: businessesRepository },
        { provide: WebhookEndpointsRepository, useValue: endpointsRepository },
        { provide: WebhookDeliveriesRepository, useValue: deliveriesRepository },
        { provide: ApiKeysRepository, useValue: apiKeysRepository },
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
    endpointsRepository.endpoints.length = 0;
    deliveriesRepository.deliveries.length = 0;
    apiKeysRepository.apiKeys.length = 0;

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

  function endpointsPath(businessId: string = businessAId): string {
    return `/api/businesses/${businessId}/webhook-endpoints`;
  }

  function deliveriesPath(businessId: string = businessAId): string {
    return `/api/businesses/${businessId}/webhook-deliveries`;
  }

  function apiKeysPath(businessId: string = businessAId): string {
    return `/api/businesses/${businessId}/api-keys`;
  }

  it('requires a session and tenant membership; owner and admin manage endpoints', async () => {
    await request(app.getHttpServer()).get(endpointsPath()).expect(401);
    await request(app.getHttpServer()).get(deliveriesPath()).expect(401);
    await request(app.getHttpServer()).get(apiKeysPath()).expect(401);

    await request(app.getHttpServer())
      .get(endpointsPath())
      .set('Cookie', strangerCookie)
      .expect(404)
      .expect((strangerResponse) => {
        expect(strangerResponse.body.code).toBe('BUSINESS_NOT_FOUND');
      });

    const createResponse = await request(app.getHttpServer())
      .post(endpointsPath())
      .set('Cookie', adminCookie)
      .send({
        url: 'http://mock-external:3003/webhooks/booking',
        events: ['booking.created', 'booking.cancelled'],
      })
      .expect(201);
    expect(createResponse.body).toMatchObject({
      businessId: businessAId,
      url: 'http://mock-external:3003/webhooks/booking',
      events: ['booking.created', 'booking.cancelled'],
      isActive: true,
    });
    expect(createResponse.body.secret).toMatch(/^whsec_[0-9a-f]{48}$/);

    const listResponse = await request(app.getHttpServer())
      .get(endpointsPath())
      .set('Cookie', ownerCookie)
      .expect(200);
    expect(listResponse.body).toHaveLength(1);
    expect(listResponse.body[0]).not.toHaveProperty('secret');

    const foreignEndpoint = endpointsRepository.seedEndpoint({ businessId: businessBId });
    await request(app.getHttpServer())
      .patch(`${endpointsPath()}/${foreignEndpoint.id}`)
      .set('Cookie', ownerCookie)
      .send({ isActive: false })
      .expect(404)
      .expect((foreignResponse) => {
        expect(foreignResponse.body.code).toBe('WEBHOOK_ENDPOINT_NOT_FOUND');
      });
    await request(app.getHttpServer())
      .post(`${endpointsPath()}/not-a-uuid/rotate-secret`)
      .set('Cookie', ownerCookie)
      .expect(404)
      .expect((malformedResponse) => {
        expect(malformedResponse.body.code).toBe('WEBHOOK_ENDPOINT_NOT_FOUND');
      });
    await request(app.getHttpServer())
      .delete(`${endpointsPath()}/${randomUUID()}`)
      .set('Cookie', ownerCookie)
      .expect(404);
  });

  it('updates an endpoint, rotates its secret once, soft-deactivates and reactivates it', async () => {
    const createdResponse = await request(app.getHttpServer())
      .post(endpointsPath())
      .set('Cookie', ownerCookie)
      .send({ url: 'http://mock-external:3003/webhooks/booking', events: ['booking.created'] })
      .expect(201);
    const endpointId = createdResponse.body.id as string;
    const initialSecret = createdResponse.body.secret as string;

    const updateResponse = await request(app.getHttpServer())
      .patch(`${endpointsPath()}/${endpointId}`)
      .set('Cookie', ownerCookie)
      .send({
        url: 'https://example.com/hooks/booking',
        events: ['booking.updated', 'booking.cancelled'],
        isActive: false,
      })
      .expect(200);
    expect(updateResponse.body).toMatchObject({
      id: endpointId,
      url: 'https://example.com/hooks/booking',
      events: ['booking.updated', 'booking.cancelled'],
      isActive: false,
    });
    expect(updateResponse.body).not.toHaveProperty('secret');

    const rotateResponse = await request(app.getHttpServer())
      .post(`${endpointsPath()}/${endpointId}/rotate-secret`)
      .set('Cookie', adminCookie)
      .expect(200);
    expect(rotateResponse.body.secret).toMatch(/^whsec_[0-9a-f]{48}$/);
    expect(rotateResponse.body.secret).not.toBe(initialSecret);
    const rotatedSecret = rotateResponse.body.secret as string;

    await request(app.getHttpServer())
      .delete(`${endpointsPath()}/${endpointId}`)
      .set('Cookie', adminCookie)
      .expect(204);
    await request(app.getHttpServer())
      .delete(`${endpointsPath()}/${endpointId}`)
      .set('Cookie', adminCookie)
      .expect(204);
    const deactivatedList = await request(app.getHttpServer())
      .get(endpointsPath())
      .set('Cookie', ownerCookie)
      .expect(200);
    expect(deactivatedList.body[0]).toMatchObject({ id: endpointId, isActive: false });
    expect(endpointsRepository.endpoints[0]?.secret).toBe(rotatedSecret);

    const reactivatedResponse = await request(app.getHttpServer())
      .patch(`${endpointsPath()}/${endpointId}`)
      .set('Cookie', ownerCookie)
      .send({ isActive: true })
      .expect(200);
    expect(reactivatedResponse.body.isActive).toBe(true);

    const invalidUrlResponse = await request(app.getHttpServer())
      .post(endpointsPath())
      .set('Cookie', ownerCookie)
      .send({ url: 'not-a-url', events: ['booking.created'] })
      .expect(400);
    expect(invalidUrlResponse.body.code).toBe('VALIDATION_FAILED');
    const emptyEventsResponse = await request(app.getHttpServer())
      .post(endpointsPath())
      .set('Cookie', ownerCookie)
      .send({ url: 'https://example.com/hook', events: [] })
      .expect(400);
    expect(emptyEventsResponse.body.code).toBe('VALIDATION_FAILED');
    const duplicateEventsResponse = await request(app.getHttpServer())
      .post(endpointsPath())
      .set('Cookie', ownerCookie)
      .send({ url: 'https://example.com/hook', events: ['booking.created', 'booking.created'] })
      .expect(400);
    expect(duplicateEventsResponse.body.code).toBe('VALIDATION_FAILED');
  });

  it('lists deliveries with status and eventType filters and retries only failed deliveries', async () => {
    const endpointA = endpointsRepository.seedEndpoint({ businessId: businessAId });
    const endpointB = endpointsRepository.seedEndpoint({ businessId: businessBId });
    const failedDelivery = deliveriesRepository.seedDelivery({
      businessId: businessAId,
      endpointId: endpointA.id,
      eventType: 'booking.created',
      status: 'failed',
      attempts: 6,
      lastResponseStatus: 500,
      lastError: 'HTTP 500',
    });
    const deliveredDelivery = deliveriesRepository.seedDelivery({
      businessId: businessAId,
      endpointId: endpointA.id,
      eventType: 'booking.cancelled',
      status: 'delivered',
      attempts: 1,
      lastResponseStatus: 200,
    });
    const pendingDelivery = deliveriesRepository.seedDelivery({
      businessId: businessAId,
      endpointId: endpointA.id,
      eventType: 'booking.updated',
      status: 'pending',
      attempts: 1,
    });
    const foreignDelivery = deliveriesRepository.seedDelivery({
      businessId: businessBId,
      endpointId: endpointB.id,
      eventType: 'booking.created',
      status: 'failed',
      attempts: 6,
    });

    const listAllResponse = await request(app.getHttpServer())
      .get(deliveriesPath())
      .set('Cookie', ownerCookie)
      .expect(200);
    expect(listAllResponse.body).toHaveLength(3);
    expect(listAllResponse.body[0]).toMatchObject({ id: pendingDelivery.id });
    expect(listAllResponse.body[0]).not.toHaveProperty('endpointUrl');

    const failedOnlyResponse = await request(app.getHttpServer())
      .get(`${deliveriesPath()}?status=failed`)
      .set('Cookie', ownerCookie)
      .expect(200);
    expect(failedOnlyResponse.body.map((delivery: { id: string }) => delivery.id)).toEqual([
      failedDelivery.id,
    ]);

    const cancelledOnlyResponse = await request(app.getHttpServer())
      .get(`${deliveriesPath()}?eventType=booking.cancelled`)
      .set('Cookie', ownerCookie)
      .expect(200);
    expect(cancelledOnlyResponse.body.map((delivery: { id: string }) => delivery.id)).toEqual([
      deliveredDelivery.id,
    ]);

    const combinedFilterResponse = await request(app.getHttpServer())
      .get(`${deliveriesPath()}?status=delivered&eventType=booking.updated`)
      .set('Cookie', ownerCookie)
      .expect(200);
    expect(combinedFilterResponse.body).toHaveLength(0);

    const invalidFilterResponse = await request(app.getHttpServer())
      .get(`${deliveriesPath()}?status=dead`)
      .set('Cookie', ownerCookie)
      .expect(400);
    expect(invalidFilterResponse.body.code).toBe('VALIDATION_FAILED');

    const retryResponse = await request(app.getHttpServer())
      .post(`${deliveriesPath()}/${failedDelivery.id}/retry`)
      .set('Cookie', adminCookie)
      .expect(200);
    expect(retryResponse.body).toMatchObject({
      id: failedDelivery.id,
      status: 'pending',
      attempts: 0,
      lastError: 'HTTP 500',
    });

    const retryDeliveredResponse = await request(app.getHttpServer())
      .post(`${deliveriesPath()}/${deliveredDelivery.id}/retry`)
      .set('Cookie', ownerCookie)
      .expect(409);
    expect(retryDeliveredResponse.body.code).toBe('CONFLICT');

    const retryPendingResponse = await request(app.getHttpServer())
      .post(`${deliveriesPath()}/${pendingDelivery.id}/retry`)
      .set('Cookie', ownerCookie)
      .expect(409);
    expect(retryPendingResponse.body.code).toBe('CONFLICT');

    const retryMissingResponse = await request(app.getHttpServer())
      .post(`${deliveriesPath()}/${randomUUID()}/retry`)
      .set('Cookie', ownerCookie)
      .expect(404);
    expect(retryMissingResponse.body.code).toBe('WEBHOOK_DELIVERY_NOT_FOUND');

    const retryForeignResponse = await request(app.getHttpServer())
      .post(`${deliveriesPath()}/${foreignDelivery.id}/retry`)
      .set('Cookie', ownerCookie)
      .expect(404);
    expect(retryForeignResponse.body.code).toBe('WEBHOOK_DELIVERY_NOT_FOUND');
  });

  it('creates API keys with a one-time secret, hides secrets in the list and revokes keys idempotently', async () => {
    const createResponse = await request(app.getHttpServer())
      .post(apiKeysPath())
      .set('Cookie', adminCookie)
      .send({ name: '  CRM integration  ' })
      .expect(201);
    expect(createResponse.body).toEqual({
      apiKey: {
        id: expect.any(String),
        businessId: businessAId,
        name: 'CRM integration',
        keyPrefix: expect.any(String),
        lastUsedAt: null,
        revokedAt: null,
        createdAt: expect.any(String),
      },
      secret: expect.stringMatching(/^hb_live_/),
    });
    const createdSecret = createResponse.body.secret as string;
    expect(createResponse.body.apiKey.keyPrefix).toBe(createdSecret.slice(0, 12));
    expect(apiKeysRepository.apiKeys[0]?.keyHash).toBe(
      createHash('sha256').update(createdSecret).digest('hex'),
    );
    expect(apiKeysRepository.apiKeys[0]).not.toHaveProperty('secret');

    const listResponse = await request(app.getHttpServer())
      .get(apiKeysPath())
      .set('Cookie', ownerCookie)
      .expect(200);
    expect(listResponse.body).toHaveLength(1);
    expect(listResponse.body[0]).not.toHaveProperty('secret');
    expect(listResponse.body[0]).not.toHaveProperty('keyHash');

    const apiKeyId = createResponse.body.apiKey.id as string;
    await request(app.getHttpServer())
      .delete(`${apiKeysPath()}/${apiKeyId}`)
      .set('Cookie', ownerCookie)
      .expect(204);
    await request(app.getHttpServer())
      .delete(`${apiKeysPath()}/${apiKeyId}`)
      .set('Cookie', ownerCookie)
      .expect(204);
    const revokedList = await request(app.getHttpServer())
      .get(apiKeysPath())
      .set('Cookie', ownerCookie)
      .expect(200);
    expect(revokedList.body[0].revokedAt).toEqual(expect.any(String));

    const foreignKey = apiKeysRepository.seedApiKey({ businessId: businessBId });
    const foreignResponse = await request(app.getHttpServer())
      .delete(`${apiKeysPath()}/${foreignKey.id}`)
      .set('Cookie', ownerCookie)
      .expect(404);
    expect(foreignResponse.body.code).toBe('API_KEY_NOT_FOUND');
    const malformedResponse = await request(app.getHttpServer())
      .delete(`${apiKeysPath()}/not-a-uuid`)
      .set('Cookie', ownerCookie)
      .expect(404);
    expect(malformedResponse.body.code).toBe('API_KEY_NOT_FOUND');
    const invalidNameResponse = await request(app.getHttpServer())
      .post(apiKeysPath())
      .set('Cookie', ownerCookie)
      .send({ name: '   ' })
      .expect(400);
    expect(invalidNameResponse.body.code).toBe('VALIDATION_FAILED');
  });
});
