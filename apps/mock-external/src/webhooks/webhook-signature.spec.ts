import { describe, expect, it } from 'vitest';
import { createMockWebhookSignature, verifyMockWebhookSignature } from './webhook-signature';

const deterministicBody = '{"id":"evt_1","type":"booking.created"}';

describe('mock webhook signature verification', () => {
  it('matches the platform deterministic HMAC-SHA256 vector', () => {
    expect(createMockWebhookSignature('whsec_test_secret', '1700000000', deterministicBody)).toBe(
      'sha256=f2554328e7ed4743374249c0b5c9ab349e504446977c95d3aff5883bd46c6089',
    );
    expect(
      verifyMockWebhookSignature(
        'whsec_test_secret',
        '1700000000',
        deterministicBody,
        'sha256=f2554328e7ed4743374249c0b5c9ab349e504446977c95d3aff5883bd46c6089',
      ),
    ).toBe(true);
  });

  it('rejects wrong secrets, timestamps, bodies and malformed headers', () => {
    const signature = createMockWebhookSignature(
      'whsec_test_secret',
      '1700000000',
      deterministicBody,
    );
    expect(verifyMockWebhookSignature('other', '1700000000', deterministicBody, signature)).toBe(
      false,
    );
    expect(
      verifyMockWebhookSignature('whsec_test_secret', '1700000001', deterministicBody, signature),
    ).toBe(false);
    expect(
      verifyMockWebhookSignature(
        'whsec_test_secret',
        '1700000000',
        `${deterministicBody} `,
        signature,
      ),
    ).toBe(false);
    expect(
      verifyMockWebhookSignature('whsec_test_secret', '1700000000', deterministicBody, ''),
    ).toBe(false);
  });
});
