import { afterEach, describe, expect, it, vi } from 'vitest';
import { WebhookDeliverySender } from './webhook-delivery.sender';

const deliveryRequest = {
  url: 'http://mock-external:3003/webhooks/booking',
  headers: { 'X-Webhook-Id': 'evt-1' },
  body: '{"id":"evt-1"}',
  timeoutMs: 100,
};

describe('WebhookDeliverySender', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('treats 2xx as delivered and non-2xx as a retriable HTTP error', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response('ok', { status: 202 }))
      .mockResolvedValueOnce(new Response('bad gateway', { status: 502 }));
    vi.stubGlobal('fetch', fetchMock);
    const sender = new WebhookDeliverySender();

    await expect(sender.send(deliveryRequest)).resolves.toEqual({
      isSuccess: true,
      status: 202,
      error: null,
    });
    await expect(sender.send(deliveryRequest)).resolves.toEqual({
      isSuccess: false,
      status: 502,
      error: 'HTTP 502',
    });
  });

  it('never throws on network or timeout errors so the worker keeps running', async () => {
    const timeoutError = Object.assign(new Error('timed out'), { name: 'TimeoutError' });
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new Error('ECONNREFUSED'))
      .mockRejectedValueOnce(timeoutError);
    vi.stubGlobal('fetch', fetchMock);
    const sender = new WebhookDeliverySender();

    await expect(sender.send(deliveryRequest)).resolves.toEqual({
      isSuccess: false,
      status: null,
      error: 'Network error: ECONNREFUSED',
    });
    await expect(sender.send(deliveryRequest)).resolves.toEqual({
      isSuccess: false,
      status: null,
      error: 'Request timed out after 100 ms',
    });
  });
});
