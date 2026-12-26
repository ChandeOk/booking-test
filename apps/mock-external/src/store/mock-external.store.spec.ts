import { beforeEach, describe, expect, it } from 'vitest';
import { createMockWebhookSignature } from '../webhooks/webhook-signature';
import { MockExternalStore } from './mock-external.store';

const webhookSecret = 'whsec_test_secret';
const timestamp = '1700000000';

function buildEventPayload(eventInput: {
  eventId: string;
  eventType?: string;
  bookingId?: string;
  status?: string;
}): Record<string, unknown> {
  return {
    id: eventInput.eventId,
    type: eventInput.eventType ?? 'booking.created',
    occurredAt: '2026-12-26T12:00:00.000Z',
    businessId: '00000000-0000-4000-8000-000000000001',
    data: {
      booking: {
        id: eventInput.bookingId ?? '00000000-0000-4000-8000-000000000010',
        businessId: '00000000-0000-4000-8000-000000000001',
        hallId: '00000000-0000-4000-8000-000000000020',
        clientName: 'Анна',
        startsAt: '2026-12-28T07:00:00.000Z',
        endsAt: '2026-12-28T08:00:00.000Z',
        status: eventInput.status ?? 'confirmed',
        totalAmount: 135_000,
      },
    },
  };
}

function receiveSignedWebhook(
  store: MockExternalStore,
  payload: Record<string, unknown>,
  options: { eventId?: string; secret?: string; timestamp?: string } = {},
) {
  const rawBody = JSON.stringify(payload);
  const headerTimestamp = options.timestamp ?? timestamp;
  return store.receiveWebhook({
    rawBody,
    payload,
    eventIdHeader: options.eventId ?? String(payload.id),
    timestampHeader: headerTimestamp,
    signatureHeader: createMockWebhookSignature(
      options.secret ?? webhookSecret,
      headerTimestamp,
      rawBody,
    ),
  });
}

describe('MockExternalStore', () => {
  let store: MockExternalStore;

  beforeEach(() => {
    store = new MockExternalStore();
    store.updateSettings({
      apiBaseUrl: 'http://api:3000/',
      apiKey: 'hb_live_test',
      businessId: '00000000-0000-4000-8000-000000000001',
      webhookSecret,
    });
  });

  it('accepts a signed event once, deduplicates retries by X-Webhook-Id and journals attempts', () => {
    const payload = buildEventPayload({ eventId: 'evt-1' });

    const firstReceipt = receiveSignedWebhook(store, payload);
    expect(firstReceipt).toEqual({
      status: 'received',
      eventId: 'evt-1',
      signatureStatus: 'valid',
      attempt: 1,
    });
    expect(store.listBookings()).toHaveLength(1);
    expect(store.listBookings()[0]).toMatchObject({
      bookingId: '00000000-0000-4000-8000-000000000010',
      clientName: 'Анна',
      status: 'confirmed',
      totalAmount: 135_000,
      lastEventType: 'booking.created',
    });

    const duplicateReceipt = receiveSignedWebhook(store, payload);
    expect(duplicateReceipt).toEqual({
      status: 'duplicate',
      eventId: 'evt-1',
      signatureStatus: 'valid',
      attempt: 2,
    });
    expect(store.listInbox()).toHaveLength(2);
    expect(store.listInbox()[0]).toMatchObject({
      eventId: 'evt-1',
      result: 'duplicate',
      attempt: 2,
    });
    expect(store.listInbox()[1]).toMatchObject({
      eventId: 'evt-1',
      result: 'received',
      attempt: 1,
    });
    expect(store.listBookings()).toHaveLength(1);
  });

  it('journals an invalid signature without processing and still accepts a later valid delivery', () => {
    const payload = buildEventPayload({ eventId: 'evt-2', bookingId: 'booking-2' });
    const invalidReceipt = receiveSignedWebhook(store, payload, { secret: 'wrong_secret' });
    expect(invalidReceipt).toEqual({
      status: 'invalid_signature',
      eventId: 'evt-2',
      signatureStatus: 'invalid',
      attempt: 1,
    });
    expect(store.listBookings()).toHaveLength(0);
    expect(store.listInbox()[0]).toMatchObject({
      eventId: 'evt-2',
      signatureStatus: 'invalid',
      result: 'invalid_signature',
    });

    const validReceipt = receiveSignedWebhook(store, payload);
    expect(validReceipt).toEqual({
      status: 'received',
      eventId: 'evt-2',
      signatureStatus: 'valid',
      attempt: 2,
    });
    expect(store.listBookings()).toHaveLength(1);
    expect(store.listBookings()[0]?.bookingId).toBe('booking-2');
  });

  it('marks deliveries with a missing signature header as invalid when a secret is configured', () => {
    const payload = buildEventPayload({ eventId: 'evt-3' });
    const receipt = store.receiveWebhook({
      rawBody: JSON.stringify(payload),
      payload,
      eventIdHeader: 'evt-3',
    });
    expect(receipt.signatureStatus).toBe('invalid');
    expect(receipt.status).toBe('invalid_signature');
  });

  it('accepts deliveries as unverified when no verification secret is configured', () => {
    store.updateSettings({
      apiBaseUrl: 'http://api:3000',
      apiKey: '',
      businessId: '',
      webhookSecret: '',
    });
    const payload = buildEventPayload({ eventId: 'evt-4' });
    const receipt = store.receiveWebhook({
      rawBody: JSON.stringify(payload),
      payload,
      eventIdHeader: 'evt-4',
    });
    expect(receipt).toEqual({
      status: 'received',
      eventId: 'evt-4',
      signatureStatus: 'unverified',
      attempt: 1,
    });
  });

  it('keeps connection settings across journal reset and trims trailing slashes of the API URL', () => {
    expect(store.getSettings().apiBaseUrl).toBe('http://api:3000');
    receiveSignedWebhook(store, buildEventPayload({ eventId: 'evt-5' }));
    store.setLastAction({
      action: 'completed',
      bookingId: '00000000-0000-4000-8000-000000000010',
      reason: null,
      idempotencyKey: 'mock-key-1',
    });
    store.recordActionLog({
      id: 'log-1',
      bookingId: '00000000-0000-4000-8000-000000000010',
      action: 'completed',
      idempotencyKey: 'mock-key-1',
      requestMethod: 'PATCH',
      requestPath: '/api/integrations/v1/bookings/00000000-0000-4000-8000-000000000010/status',
      requestBody: { status: 'completed' },
      responseStatus: 200,
      responseBody: { booking: { status: 'completed', version: 2 }, changed: true },
      isReplayed: false,
      error: null,
      performedAt: '2026-12-26T12:05:00.000Z',
    });
    expect(store.listActionLogs()).toHaveLength(1);
    expect(store.listBookings()[0]?.status).toBe('completed');

    store.clearJournal();
    expect(store.listInbox()).toHaveLength(0);
    expect(store.listBookings()).toHaveLength(0);
    expect(store.listActionLogs()).toHaveLength(0);
    expect(store.getLastAction('00000000-0000-4000-8000-000000000010')).toBeUndefined();
    expect(store.getSettings()).toMatchObject({
      apiBaseUrl: 'http://api:3000',
      apiKey: 'hb_live_test',
    });
  });
});
