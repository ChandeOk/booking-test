import { afterEach, describe, expect, it, vi } from 'vitest';
import { MockExternalStore } from '../store/mock-external.store';
import { IncomingClientService } from './incoming-client.service';

function createService(): { store: MockExternalStore; service: IncomingClientService } {
  const store = new MockExternalStore();
  store.updateSettings({
    apiBaseUrl: 'http://api:3000/',
    apiKey: 'hb_live_test_key',
    businessId: 'business-1',
    webhookSecret: '',
  });
  return { store, service: new IncomingClientService(store) };
}

describe('IncomingClientService', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('sends a status change request with API key and idempotency key and exposes the replay header', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ booking: { status: 'completed' }, changed: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json', 'Idempotency-Replayed': 'true' },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const { service } = createService();

    const actionLog = await service.performAction({
      action: 'completed',
      bookingId: 'booking-1',
      reason: null,
      idempotencyKey: 'mock-key-1',
    });

    expect(fetchMock).toHaveBeenCalledWith(
      'http://api:3000/api/integrations/v1/bookings/booking-1/status',
      expect.objectContaining({
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'X-Api-Key': 'hb_live_test_key',
          'Idempotency-Key': 'mock-key-1',
        },
        body: JSON.stringify({ status: 'completed' }),
      }),
    );
    expect(actionLog).toMatchObject({
      action: 'completed',
      bookingId: 'booking-1',
      idempotencyKey: 'mock-key-1',
      requestMethod: 'PATCH',
      requestPath: '/api/integrations/v1/bookings/booking-1/status',
      requestBody: { status: 'completed' },
      responseStatus: 200,
      responseBody: { booking: { status: 'completed' }, changed: true },
      isReplayed: true,
      error: null,
    });
  });

  it('sends cancel requests to the cancel endpoint with an optional reason', async () => {
    const fetchMock = vi.fn().mockImplementation(
      async () =>
        new Response(JSON.stringify({ booking: { status: 'cancelled' }, changed: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const { service } = createService();

    const withReason = await service.performAction({
      action: 'cancel',
      bookingId: 'booking-2',
      reason: '  Клиент не пришёл  ',
      idempotencyKey: 'mock-key-2',
    });
    expect(fetchMock).toHaveBeenLastCalledWith(
      'http://api:3000/api/integrations/v1/bookings/booking-2/cancel',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ reason: 'Клиент не пришёл' }),
      }),
    );
    expect(withReason).toMatchObject({
      requestMethod: 'POST',
      responseStatus: 200,
      isReplayed: false,
    });

    await service.performAction({
      action: 'cancel',
      bookingId: 'booking-2',
      reason: '   ',
      idempotencyKey: 'mock-key-3',
    });
    expect(fetchMock).toHaveBeenLastCalledWith(
      'http://api:3000/api/integrations/v1/bookings/booking-2/cancel',
      expect.objectContaining({ body: JSON.stringify({}) }),
    );
  });

  it('reports API errors, missing API key and network failures without throwing', async () => {
    const errorResponseFetch = vi
      .fn()
      .mockResolvedValue(
        new Response(
          JSON.stringify({ code: 'INVALID_STATUS_TRANSITION', message: 'Only confirmed' }),
          { status: 409, headers: { 'Content-Type': 'application/json' } },
        ),
      );
    vi.stubGlobal('fetch', errorResponseFetch);
    const { store, service } = createService();

    const conflictLog = await service.performAction({
      action: 'no_show',
      bookingId: 'booking-3',
      reason: null,
      idempotencyKey: 'mock-key-4',
    });
    expect(conflictLog).toMatchObject({
      responseStatus: 409,
      responseBody: { code: 'INVALID_STATUS_TRANSITION', message: 'Only confirmed' },
      error: null,
    });

    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('connect ECONNREFUSED')));
    const networkLog = await service.performAction({
      action: 'completed',
      bookingId: 'booking-3',
      reason: null,
      idempotencyKey: 'mock-key-5',
    });
    expect(networkLog).toMatchObject({
      responseStatus: null,
      responseBody: null,
      error: 'connect ECONNREFUSED',
    });

    store.updateSettings({
      apiBaseUrl: 'http://api:3000',
      apiKey: '',
      businessId: '',
      webhookSecret: '',
    });
    const missingKeyLog = await service.performAction({
      action: 'completed',
      bookingId: 'booking-3',
      reason: null,
      idempotencyKey: 'mock-key-6',
    });
    expect(missingKeyLog.error).toContain('X-Api-Key');
    expect(missingKeyLog.responseStatus).toBeNull();
  });
});
