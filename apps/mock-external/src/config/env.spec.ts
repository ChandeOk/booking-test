import { describe, expect, it } from 'vitest';
import { parseMockEnv } from './env';

describe('parseMockEnv', () => {
  it('uses port 3003 and local API URL by default', () => {
    const parsedEnv = parseMockEnv({});

    expect(parsedEnv.PORT).toBe(3003);
    expect(parsedEnv.API_BASE_URL).toBe('http://localhost:3000');
    expect(parsedEnv.NODE_ENV).toBe('development');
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
