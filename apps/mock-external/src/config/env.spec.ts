import { describe, expect, it } from 'vitest';
import { parseMockEnv } from './env';

describe('parseMockEnv', () => {
  it('uses port 3003 and local API URL by default', () => {
    const parsedEnv = parseMockEnv({});

    expect(parsedEnv.PORT).toBe(3003);
    expect(parsedEnv.API_BASE_URL).toBe('http://localhost:3000');
    expect(parsedEnv.NODE_ENV).toBe('development');
    expect(parsedEnv.WEBHOOK_SECRET).toBe('');
    expect(parsedEnv.DEFAULT_BUSINESS_ID).toBe('');
    expect(parsedEnv.DEFAULT_API_KEY).toBe('');
  });

  it('keeps explicit integration defaults from the environment', () => {
    const parsedEnv = parseMockEnv({
      WEBHOOK_SECRET: 'whsec_demo',
      DEFAULT_BUSINESS_ID: 'business-1',
      DEFAULT_API_KEY: 'hb_live_demo',
    });

    expect(parsedEnv.WEBHOOK_SECRET).toBe('whsec_demo');
    expect(parsedEnv.DEFAULT_BUSINESS_ID).toBe('business-1');
    expect(parsedEnv.DEFAULT_API_KEY).toBe('hb_live_demo');
  });

  it('coerces PORT and keeps an explicit API_BASE_URL', () => {
    const parsedEnv = parseMockEnv({ PORT: '4103', API_BASE_URL: 'http://api:3000' });

    expect(parsedEnv.PORT).toBe(4103);
    expect(parsedEnv.API_BASE_URL).toBe('http://api:3000');
  });

  it('rejects an invalid API_BASE_URL', () => {
    expect(() => parseMockEnv({ API_BASE_URL: 'not-a-url' })).toThrow();
  });
});
