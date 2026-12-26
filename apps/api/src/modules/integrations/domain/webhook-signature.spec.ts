import { describe, expect, it } from 'vitest';
import {
  buildWebhookDeliveryHeaders,
  createWebhookSignature,
  formatWebhookTimestamp,
  verifyWebhookSignature,
} from './webhook-signature';

const deterministicBody = '{"id":"evt_1","type":"booking.created"}';

describe('webhook signature', () => {
  it('matches a deterministic HMAC-SHA256 vector', () => {
    expect(createWebhookSignature('whsec_test_secret', '1700000000', deterministicBody)).toBe(
      'sha256=f2554328e7ed4743374249c0b5c9ab349e504446977c95d3aff5883bd46c6089',
    );
  });

  it('formats the timestamp as Unix seconds', () => {
    expect(formatWebhookTimestamp(new Date('2026-12-26T12:00:00.750Z'))).toBe('1798286400');
  });

  it('verifies a valid signature and rejects tampered input', () => {
    const signature = createWebhookSignature('whsec_test_secret', '1700000000', deterministicBody);
    expect(
      verifyWebhookSignature('whsec_test_secret', '1700000000', deterministicBody, signature),
    ).toBe(true);
    expect(verifyWebhookSignature('other_secret', '1700000000', deterministicBody, signature)).toBe(
      false,
    );
    expect(
      verifyWebhookSignature('whsec_test_secret', '1700000001', deterministicBody, signature),
    ).toBe(false);
    expect(
      verifyWebhookSignature('whsec_test_secret', '1700000000', `${deterministicBody} `, signature),
    ).toBe(false);
    expect(
      verifyWebhookSignature('whsec_test_secret', '1700000000', deterministicBody, 'short'),
    ).toBe(false);
  });

  it('builds delivery headers with the signature and raw body contract', () => {
    const headers = buildWebhookDeliveryHeaders({
      eventId: 'evt_1',
      timestamp: '1700000000',
      secret: 'whsec_test_secret',
      rawBody: deterministicBody,
    });
    expect(headers).toEqual({
      'Content-Type': 'application/json',
      'X-Webhook-Id': 'evt_1',
      'X-Webhook-Timestamp': '1700000000',
      'X-Webhook-Signature':
        'sha256=f2554328e7ed4743374249c0b5c9ab349e504446977c95d3aff5883bd46c6089',
    });
  });
});
