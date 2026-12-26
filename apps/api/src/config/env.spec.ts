import { describe, expect, it } from 'vitest';
import { parseEnv } from './env';

const localDatabaseUrl = 'postgresql://booking:booking@localhost:5432/booking';

describe('parseEnv', () => {
  it('applies development defaults when only DATABASE_URL is provided', () => {
    const parsedEnv = parseEnv({ DATABASE_URL: localDatabaseUrl });

    expect(parsedEnv.NODE_ENV).toBe('development');
    expect(parsedEnv.PORT).toBe(3000);
    expect(parsedEnv.WEB_ORIGIN).toBe('http://localhost:3001');
    expect(parsedEnv.TEST_OTP_CODE).toBe('0000');
  });

  it('coerces PORT from a string and keeps an explicit OTP code', () => {
    const parsedEnv = parseEnv({
      DATABASE_URL: localDatabaseUrl,
      PORT: '4100',
      TEST_OTP_CODE: '1234',
    });

    expect(parsedEnv.PORT).toBe(4100);
    expect(parsedEnv.TEST_OTP_CODE).toBe('1234');
  });

  it('rejects a missing DATABASE_URL', () => {
    expect(() => parseEnv({})).toThrow();
  });

  it('rejects a non-numeric PORT', () => {
    expect(() => parseEnv({ DATABASE_URL: localDatabaseUrl, PORT: 'api-port' })).toThrow();
  });

  it('rejects a TEST_OTP_CODE that is not four digits', () => {
    expect(() => parseEnv({ DATABASE_URL: localDatabaseUrl, TEST_OTP_CODE: 'abcd' })).toThrow();
  });
});
