import 'reflect-metadata';
import { createHash, randomUUID } from 'node:crypto';
import type { BookingStatus, IncomingMutationResponse, WebhookEventType } from '@booking/contracts';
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
import type {
  ApiKeyRow,
  BookingEventRow,
  BookingRow,
  IdempotencyKeyRow,
  PromoCodeRow,
  PromoRedemptionRow,
  WebhookDeliveryRow,
  WebhookEndpointRow,
} from '../../database/schema';
import { AuthGuard } from '../auth/guards/auth.guard';
import { SessionService } from '../auth/session.service';
import { mapBookingRow } from '../bookings/booking.mapper';
import type { CreateApiKeyRowInput } from './api-keys.repository';
import { ApiKeysRepository } from './api-keys.repository';
import { ApiKeysService } from './api-keys.service';
import { decideIdempotencyReplay, decideIncomingBookingMutation } from './domain/incoming-rules';
import { buildBookingWebhookEvent } from './domain/webhook-events';
import { ApiKeyGuard } from './guards/api-key.guard';
import { IncomingIntegrationsController } from './incoming-integrations.controller';
import type {
  IncomingMutationInput,
  IncomingMutationOutcome,
} from './incoming-integrations.repository';
import { IncomingIntegrationsRepository } from './incoming-integrations.repository';
import { IncomingIntegrationsService } from './incoming-integrations.service';

const testSessionSecret = 'test-session-secret-with-32-characters!!';

class InMemoryApiKeysRepository {
  readonly apiKeys: ApiKeyRow[] = [];

  seedApiKey(apiKeyInput: {
    businessId: string;
    secret: string;
    name?: string;
    revokedAt?: Date | null;
  }): ApiKeyRow {
    const apiKeyRow: ApiKeyRow = {
      id: randomUUID(),
      businessId: apiKeyInput.businessId,
      name: apiKeyInput.name ?? 'Test key',
      keyPrefix: apiKeyInput.secret.slice(0, 12),
      keyHash: createHash('sha256').update(apiKeyInput.secret).digest('hex'),
      lastUsedAt: null,
      revokedAt: apiKeyInput.revokedAt ?? null,
      createdAt: new Date(),
    };
    this.apiKeys.push(apiKeyRow);
    return apiKeyRow;
  }

  async findByKeyHash(keyHash: string): Promise<ApiKeyRow | undefined> {
    return this.apiKeys.find((apiKey) => apiKey.keyHash === keyHash);
  }

  async touchLastUsedAt(apiKeyId: string, usedAt: Date): Promise<void> {
    const apiKeyIndex = this.apiKeys.findIndex((apiKey) => apiKey.id === apiKeyId);
    const existingApiKey = this.apiKeys[apiKeyIndex];
    if (existingApiKey !== undefined) {
      this.apiKeys[apiKeyIndex] = { ...existingApiKey, lastUsedAt: usedAt };
    }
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
}

class InMemoryIncomingIntegrationsRepository {
  bookings: BookingRow[] = [];
  bookingEvents: BookingEventRow[] = [];
  idempotencyKeys: IdempotencyKeyRow[] = [];
  deliveries: WebhookDeliveryRow[] = [];
  endpoints: WebhookEndpointRow[] = [];
  promoCodes: PromoCodeRow[] = [];
  promoRedemptions: PromoRedemptionRow[] = [];

  seedBooking(bookingInput: {
    businessId: string;
    status?: BookingStatus;
    promoCodeId?: string | null;
  }): BookingRow {
    const now = new Date('2026-12-26T10:00:00.000Z');
    const promoCodeId = bookingInput.promoCodeId ?? null;
    const discountAmount = promoCodeId === null ? 0 : 15_000;
    const bookingRow: BookingRow = {
      id: randomUUID(),
      businessId: bookingInput.businessId,
      hallId: randomUUID(),
      clientUserId: null,
      clientName: 'Анна',
      clientPhone: '+79001234567',
      createdByUserId: null,
      startsAt: new Date('2026-12-28T07:00:00.000Z'),
      endsAt: new Date('2026-12-28T08:00:00.000Z'),
      status: bookingInput.status ?? 'confirmed',
      source: 'admin',
      baseAmount: 150_000,
      discountAmount,
      totalAmount: 150_000 - discountAmount,
      promoCodeId,
      version: 1,
      cancelledAt: null,
      createdAt: now,
      updatedAt: now,
    };
    this.bookings.push(bookingRow);
    return bookingRow;
  }

  seedEndpoint(endpointInput: {
    businessId: string;
    events?: WebhookEventType[];
    isActive?: boolean;
  }): WebhookEndpointRow {
    const endpointRow: WebhookEndpointRow = {
      id: randomUUID(),
      businessId: endpointInput.businessId,
      url: 'http://mock-external:3003/webhooks/booking',
      secret: 'whsec_test_secret',
      events: endpointInput.events ?? ['booking.created', 'booking.updated', 'booking.cancelled'],
      isActive: endpointInput.isActive ?? true,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.endpoints.push(endpointRow);
    return endpointRow;
  }

  seedPromoRedemption(bookingId: string, promoCodeId: string): void {
    const promoCodeRow: PromoCodeRow = {
      id: promoCodeId,
      businessId: 'business-1',
      code: 'DEMO10',
      discountType: 'percent',
      discountValue: 10,
      validFrom: null,
      validTo: null,
      maxUses: 100,
      usedCount: 1,
      minBookingAmount: null,
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.promoCodes.push(promoCodeRow);
    this.promoRedemptions.push({
      id: randomUUID(),
      promoCodeId,
      bookingId,
      clientUserId: null,
      discountAmount: 15_000,
      createdAt: new Date(),
      releasedAt: null,
    });
  }

  async applyMutation(mutationInput: IncomingMutationInput): Promise<IncomingMutationOutcome> {
    const bookingIndex = this.bookings.findIndex(
      (booking) =>
        booking.businessId === mutationInput.businessId && booking.id === mutationInput.bookingId,
    );
    const existingBooking = this.bookings[bookingIndex];
    if (existingBooking === undefined) {
      return { kind: 'not_found' };
    }

    const storedKey = this.idempotencyKeys.find(
      (idempotencyKey) =>
        idempotencyKey.businessId === mutationInput.businessId &&
        idempotencyKey.key === mutationInput.idempotencyKey,
    );
    const replayDecision = decideIdempotencyReplay(
      storedKey?.requestHash ?? null,
      mutationInput.requestHash,
    );
    if (replayDecision === 'conflict') {
      return { kind: 'key_conflict' };
    }
    if (replayDecision === 'replay' && storedKey !== undefined) {
      return {
        kind: 'replayed',
        responseStatus: storedKey.responseStatus,
        responseBody: storedKey.responseBody as unknown as IncomingMutationResponse,
      };
    }

    const mutationDecision = decideIncomingBookingMutation(
      existingBooking.status,
      mutationInput.targetStatus,
    );
    if (mutationDecision === 'conflict') {
      throw new DomainError(
        'INVALID_STATUS_TRANSITION',
        `Booking status cannot be changed from ${existingBooking.status} to ${mutationInput.targetStatus}`,
      );
    }

    let finalBookingRow = existingBooking;
    if (mutationDecision === 'apply') {
      finalBookingRow = {
        ...existingBooking,
        status: mutationInput.targetStatus,
        version: existingBooking.version + 1,
        cancelledAt:
          mutationInput.action === 'cancel' ? mutationInput.now : existingBooking.cancelledAt,
        updatedAt: mutationInput.now,
      };
      this.bookings[bookingIndex] = finalBookingRow;

      if (mutationInput.action === 'cancel') {
        const redemptionIndex = this.promoRedemptions.findIndex(
          (redemption) =>
            redemption.bookingId === mutationInput.bookingId && redemption.releasedAt === null,
        );
        const existingRedemption = this.promoRedemptions[redemptionIndex];
        if (existingRedemption !== undefined) {
          this.promoRedemptions[redemptionIndex] = {
            ...existingRedemption,
            releasedAt: mutationInput.now,
          };
          const promoCodeIndex = this.promoCodes.findIndex(
            (promoCode) => promoCode.id === existingRedemption.promoCodeId,
          );
          const existingPromoCode = this.promoCodes[promoCodeIndex];
          if (existingPromoCode !== undefined) {
            this.promoCodes[promoCodeIndex] = {
              ...existingPromoCode,
              usedCount: Math.max(0, existingPromoCode.usedCount - 1),
            };
          }
        }
        this.bookingEvents.push({
          id: randomUUID(),
          businessId: mutationInput.businessId,
          bookingId: mutationInput.bookingId,
          type: 'cancelled',
          actorType: 'external',
          actorUserId: null,
          payload: {
            reason: mutationInput.reason,
            previousStatus: existingBooking.status,
            status: 'cancelled',
            cancelledAt: mutationInput.now.toISOString(),
            cancelledBy: 'external',
            apiKeyId: mutationInput.apiKeyId,
            promoCodeId: existingBooking.promoCodeId,
          },
          createdAt: mutationInput.now,
        });
      } else {
        this.bookingEvents.push({
          id: randomUUID(),
          businessId: mutationInput.businessId,
          bookingId: mutationInput.bookingId,
          type: 'status_changed',
          actorType: 'external',
          actorUserId: null,
          payload: {
            previousStatus: existingBooking.status,
            status: mutationInput.targetStatus,
            changedBy: 'external',
            apiKeyId: mutationInput.apiKeyId,
          },
          createdAt: mutationInput.now,
        });
      }

      const eventType: WebhookEventType =
        mutationInput.action === 'cancel' ? 'booking.cancelled' : 'booking.updated';
      for (const endpoint of this.endpoints.filter(
        (candidateEndpoint) =>
          candidateEndpoint.businessId === mutationInput.businessId &&
          candidateEndpoint.isActive &&
          candidateEndpoint.events.includes(eventType),
      )) {
        const eventId = randomUUID();
        const event = buildBookingWebhookEvent({
          eventId,
          type: eventType,
          occurredAt: mutationInput.now,
          businessId: mutationInput.businessId,
          booking: mapBookingRow(finalBookingRow),
        });
        this.deliveries.push({
          id: randomUUID(),
          endpointId: endpoint.id,
          businessId: mutationInput.businessId,
          eventId,
          eventType,
          payload: event as unknown as Record<string, unknown>,
          status: 'pending',
          attempts: 0,
          nextAttemptAt: mutationInput.now,
          lastResponseStatus: null,
          lastError: null,
          deliveredAt: null,
          createdAt: mutationInput.now,
          updatedAt: mutationInput.now,
        });
      }
    }

    const responseBody: IncomingMutationResponse = {
      booking: mapBookingRow(finalBookingRow),
      changed: mutationDecision === 'apply',
    };
    this.idempotencyKeys.push({
      id: randomUUID(),
      businessId: mutationInput.businessId,
      key: mutationInput.idempotencyKey,
      requestHash: mutationInput.requestHash,
      responseStatus: 200,
      responseBody: responseBody as unknown as Record<string, unknown>,
      createdAt: mutationInput.now,
    });
    return { kind: 'applied', responseStatus: 200, responseBody };
  }
}

describe('Incoming integrations API HTTP flow', () => {
  let app: INestApplication;
  let apiKeysRepository: InMemoryApiKeysRepository;
  let incomingRepository: InMemoryIncomingIntegrationsRepository;

  const businessAId = randomUUID();
  const businessBId = randomUUID();
  const apiKeyA = 'hb_live_test_key_business_a_0001';
  const apiKeyB = 'hb_live_test_key_business_b_0001';
  const revokedApiKey = 'hb_live_test_key_revoked_0001';
  let apiKeyARow: ApiKeyRow;

  beforeAll(async () => {
    apiKeysRepository = new InMemoryApiKeysRepository();
    incomingRepository = new InMemoryIncomingIntegrationsRepository();

    const moduleRef = await Test.createTestingModule({
      imports: [
        JwtModule.register({
          secret: testSessionSecret,
          signOptions: { expiresIn: '30d' },
        }),
      ],
      controllers: [IncomingIntegrationsController],
      providers: [
        IncomingIntegrationsService,
        ApiKeyGuard,
        ApiKeysService,
        SessionService,
        { provide: ApiKeysRepository, useValue: apiKeysRepository },
        { provide: IncomingIntegrationsRepository, useValue: incomingRepository },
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
  });

  beforeEach(() => {
    apiKeysRepository.apiKeys.length = 0;
    incomingRepository.bookings.length = 0;
    incomingRepository.bookingEvents.length = 0;
    incomingRepository.idempotencyKeys.length = 0;
    incomingRepository.deliveries.length = 0;
    incomingRepository.endpoints.length = 0;
    incomingRepository.promoCodes.length = 0;
    incomingRepository.promoRedemptions.length = 0;

    apiKeyARow = apiKeysRepository.seedApiKey({ businessId: businessAId, secret: apiKeyA });
    apiKeysRepository.seedApiKey({ businessId: businessBId, secret: apiKeyB });
    apiKeysRepository.seedApiKey({
      businessId: businessAId,
      secret: revokedApiKey,
      revokedAt: new Date(),
    });
  });

  afterAll(async () => {
    await app.close();
  });

  function updateStatus(
    bookingId: string,
    body: Record<string, unknown>,
    options: { apiKey?: string; idempotencyKey?: string } = {},
  ) {
    const httpRequest = request(app.getHttpServer())
      .patch(`/api/integrations/v1/bookings/${bookingId}/status`)
      .send(body);
    if (options.apiKey !== undefined) {
      httpRequest.set('X-Api-Key', options.apiKey);
    }
    if (options.idempotencyKey !== undefined) {
      httpRequest.set('Idempotency-Key', options.idempotencyKey);
    }
    return httpRequest;
  }

  function cancelBooking(
    bookingId: string,
    body: Record<string, unknown>,
    options: { apiKey?: string; idempotencyKey?: string } = {},
  ) {
    const httpRequest = request(app.getHttpServer())
      .post(`/api/integrations/v1/bookings/${bookingId}/cancel`)
      .send(body);
    if (options.apiKey !== undefined) {
      httpRequest.set('X-Api-Key', options.apiKey);
    }
    if (options.idempotencyKey !== undefined) {
      httpRequest.set('Idempotency-Key', options.idempotencyKey);
    }
    return httpRequest;
  }

  it('rejects requests without an active API key and without Idempotency-Key', async () => {
    const booking = incomingRepository.seedBooking({ businessId: businessAId });

    await updateStatus(booking.id, { status: 'completed' }, { idempotencyKey: 'key-1' })
      .expect(401)
      .expect((unauthorizedResponse) => {
        expect(unauthorizedResponse.body.code).toBe('INVALID_API_KEY');
      });
    await updateStatus(
      booking.id,
      { status: 'completed' },
      { apiKey: 'hb_live_unknown_key', idempotencyKey: 'key-1' },
    )
      .expect(401)
      .expect((unknownKeyResponse) => {
        expect(unknownKeyResponse.body.code).toBe('INVALID_API_KEY');
      });
    await updateStatus(
      booking.id,
      { status: 'completed' },
      { apiKey: revokedApiKey, idempotencyKey: 'key-1' },
    )
      .expect(401)
      .expect((revokedKeyResponse) => {
        expect(revokedKeyResponse.body.code).toBe('INVALID_API_KEY');
      });
    await cancelBooking(booking.id, {}, { apiKey: revokedApiKey, idempotencyKey: 'key-1' }).expect(
      401,
    );

    await updateStatus(booking.id, { status: 'completed' }, { apiKey: apiKeyA })
      .expect(400)
      .expect((missingKeyResponse) => {
        expect(missingKeyResponse.body.code).toBe('IDEMPOTENCY_KEY_REQUIRED');
      });
    await updateStatus(
      booking.id,
      { status: 'completed' },
      { apiKey: apiKeyA, idempotencyKey: '   ' },
    )
      .expect(400)
      .expect((blankKeyResponse) => {
        expect(blankKeyResponse.body.code).toBe('IDEMPOTENCY_KEY_REQUIRED');
      });
    await updateStatus(
      booking.id,
      { status: 'cancelled' },
      { apiKey: apiKeyA, idempotencyKey: 'key-1' },
    )
      .expect(400)
      .expect((invalidStatusResponse) => {
        expect(invalidStatusResponse.body.code).toBe('VALIDATION_FAILED');
      });
  });

  it('applies an external status change, enqueues booking.updated and replays the stored response', async () => {
    const booking = incomingRepository.seedBooking({ businessId: businessAId });
    incomingRepository.seedEndpoint({ businessId: businessAId });
    incomingRepository.seedEndpoint({
      businessId: businessAId,
      events: ['booking.created'],
    });
    incomingRepository.seedEndpoint({ businessId: businessAId, isActive: false });
    incomingRepository.seedEndpoint({ businessId: businessBId });

    const appliedResponse = await updateStatus(
      booking.id,
      { status: 'completed' },
      { apiKey: apiKeyA, idempotencyKey: 'status-key-1' },
    ).expect(200);
    expect(appliedResponse.headers['idempotency-replayed']).toBeUndefined();
    expect(appliedResponse.body).toMatchObject({
      changed: true,
      booking: {
        id: booking.id,
        businessId: businessAId,
        status: 'completed',
        version: 2,
        cancelledAt: null,
      },
    });
    expect(
      apiKeysRepository.apiKeys.find((apiKey) => apiKey.id === apiKeyARow.id)?.lastUsedAt,
    ).toBeInstanceOf(Date);
    expect(incomingRepository.bookingEvents).toHaveLength(1);
    expect(incomingRepository.bookingEvents[0]).toMatchObject({
      bookingId: booking.id,
      type: 'status_changed',
      actorType: 'external',
      actorUserId: null,
      payload: {
        previousStatus: 'confirmed',
        status: 'completed',
        changedBy: 'external',
        apiKeyId: apiKeyARow.id,
      },
    });
    expect(incomingRepository.deliveries).toHaveLength(1);
    expect(incomingRepository.deliveries[0]).toMatchObject({
      eventType: 'booking.updated',
      status: 'pending',
      attempts: 0,
    });
    expect(incomingRepository.deliveries[0]?.payload).toMatchObject({
      type: 'booking.updated',
      businessId: businessAId,
      data: { booking: { id: booking.id, status: 'completed', version: 2 } },
    });
    expect(incomingRepository.idempotencyKeys).toHaveLength(1);

    const replayResponse = await updateStatus(
      booking.id,
      { status: 'completed' },
      { apiKey: apiKeyA, idempotencyKey: 'status-key-1' },
    ).expect(200);
    expect(replayResponse.headers['idempotency-replayed']).toBe('true');
    expect(replayResponse.body).toEqual(appliedResponse.body);
    expect(incomingRepository.bookings[0]?.version).toBe(2);
    expect(incomingRepository.bookingEvents).toHaveLength(1);
    expect(incomingRepository.deliveries).toHaveLength(1);
    expect(incomingRepository.idempotencyKeys).toHaveLength(1);

    const reusedKeyResponse = await updateStatus(
      booking.id,
      { status: 'no_show' },
      { apiKey: apiKeyA, idempotencyKey: 'status-key-1' },
    ).expect(409);
    expect(reusedKeyResponse.body.code).toBe('IDEMPOTENCY_KEY_REUSED');
    const otherBooking = incomingRepository.seedBooking({ businessId: businessAId });
    const reusedKeyOtherBookingResponse = await updateStatus(
      otherBooking.id,
      { status: 'completed' },
      { apiKey: apiKeyA, idempotencyKey: 'status-key-1' },
    ).expect(409);
    expect(reusedKeyOtherBookingResponse.body.code).toBe('IDEMPOTENCY_KEY_REUSED');

    const noopResponse = await updateStatus(
      booking.id,
      { status: 'completed' },
      { apiKey: apiKeyA, idempotencyKey: 'status-key-2' },
    ).expect(200);
    expect(noopResponse.headers['idempotency-replayed']).toBeUndefined();
    expect(noopResponse.body).toMatchObject({
      changed: false,
      booking: { id: booking.id, status: 'completed', version: 2 },
    });
    expect(incomingRepository.bookings[0]?.version).toBe(2);
    expect(incomingRepository.bookingEvents).toHaveLength(1);
    expect(incomingRepository.deliveries).toHaveLength(1);
    expect(incomingRepository.idempotencyKeys).toHaveLength(2);
  });

  it('rejects invalid transitions and hides bookings of other businesses', async () => {
    const booking = incomingRepository.seedBooking({ businessId: businessAId });
    incomingRepository.seedEndpoint({ businessId: businessAId });

    await updateStatus(
      booking.id,
      { status: 'completed' },
      { apiKey: apiKeyA, idempotencyKey: 'transition-1' },
    ).expect(200);
    const invalidTransitionResponse = await updateStatus(
      booking.id,
      { status: 'no_show' },
      { apiKey: apiKeyA, idempotencyKey: 'transition-2' },
    ).expect(409);
    expect(invalidTransitionResponse.body.code).toBe('INVALID_STATUS_TRANSITION');
    const cancelCompletedResponse = await cancelBooking(
      booking.id,
      {},
      { apiKey: apiKeyA, idempotencyKey: 'transition-3' },
    ).expect(409);
    expect(cancelCompletedResponse.body.code).toBe('INVALID_STATUS_TRANSITION');
    expect(incomingRepository.bookingEvents).toHaveLength(1);
    expect(incomingRepository.deliveries).toHaveLength(1);
    expect(incomingRepository.idempotencyKeys).toHaveLength(1);

    const foreignBookingResponse = await updateStatus(
      booking.id,
      { status: 'completed' },
      { apiKey: apiKeyB, idempotencyKey: 'foreign-1' },
    ).expect(404);
    expect(foreignBookingResponse.body.code).toBe('BOOKING_NOT_FOUND');
    const malformedBookingResponse = await updateStatus(
      'not-a-uuid',
      { status: 'completed' },
      { apiKey: apiKeyA, idempotencyKey: 'foreign-2' },
    ).expect(404);
    expect(malformedBookingResponse.body.code).toBe('BOOKING_NOT_FOUND');
    const missingBookingResponse = await cancelBooking(
      randomUUID(),
      {},
      { apiKey: apiKeyA, idempotencyKey: 'foreign-3' },
    ).expect(404);
    expect(missingBookingResponse.body.code).toBe('BOOKING_NOT_FOUND');
  });

  it('cancels from the external system, frees the promo limit and treats repeated cancel as a no-op', async () => {
    const promoCodeId = randomUUID();
    const booking = incomingRepository.seedBooking({ businessId: businessAId, promoCodeId });
    incomingRepository.seedPromoRedemption(booking.id, promoCodeId);
    incomingRepository.seedEndpoint({ businessId: businessAId });

    const cancelResponse = await cancelBooking(
      booking.id,
      { reason: 'Клиент не пришёл' },
      { apiKey: apiKeyA, idempotencyKey: 'cancel-key-1' },
    ).expect(200);
    expect(cancelResponse.body).toMatchObject({
      changed: true,
      booking: {
        id: booking.id,
        status: 'cancelled',
        version: 2,
        promoCodeId,
      },
    });
    expect(cancelResponse.body.booking.cancelledAt).toEqual(expect.any(String));
    expect(incomingRepository.bookingEvents).toHaveLength(1);
    expect(incomingRepository.bookingEvents[0]).toMatchObject({
      bookingId: booking.id,
      type: 'cancelled',
      actorType: 'external',
      actorUserId: null,
      payload: {
        reason: 'Клиент не пришёл',
        previousStatus: 'confirmed',
        status: 'cancelled',
        cancelledBy: 'external',
        apiKeyId: apiKeyARow.id,
        promoCodeId,
      },
    });
    expect(incomingRepository.promoRedemptions[0]?.releasedAt).toBeInstanceOf(Date);
    expect(incomingRepository.promoCodes[0]?.usedCount).toBe(0);
    expect(incomingRepository.deliveries).toHaveLength(1);
    expect(incomingRepository.deliveries[0]?.eventType).toBe('booking.cancelled');

    const replayResponse = await cancelBooking(
      booking.id,
      { reason: 'Клиент не пришёл' },
      { apiKey: apiKeyA, idempotencyKey: 'cancel-key-1' },
    ).expect(200);
    expect(replayResponse.headers['idempotency-replayed']).toBe('true');
    expect(replayResponse.body).toEqual(cancelResponse.body);

    const noopResponse = await cancelBooking(
      booking.id,
      {},
      { apiKey: apiKeyA, idempotencyKey: 'cancel-key-2' },
    ).expect(200);
    expect(noopResponse.body).toMatchObject({ changed: false, booking: { status: 'cancelled' } });
    expect(incomingRepository.bookingEvents).toHaveLength(1);
    expect(incomingRepository.deliveries).toHaveLength(1);
    expect(incomingRepository.promoCodes[0]?.usedCount).toBe(0);

    const completedResponse = await updateStatus(
      booking.id,
      { status: 'completed' },
      { apiKey: apiKeyA, idempotencyKey: 'cancel-key-3' },
    ).expect(409);
    expect(completedResponse.body.code).toBe('INVALID_STATUS_TRANSITION');

    const tooLongReasonResponse = await cancelBooking(
      booking.id,
      { reason: 'x'.repeat(501) },
      { apiKey: apiKeyA, idempotencyKey: 'cancel-key-4' },
    ).expect(400);
    expect(tooLongReasonResponse.body.code).toBe('VALIDATION_FAILED');
  });
});
