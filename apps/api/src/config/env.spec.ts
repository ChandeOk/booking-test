import { describe, expect, it } from 'vitest';
import { parseEnv } from './env';

const localDatabaseUrl = 'postgresql://booking:booking@localhost:5432/booking';

describe('parseEnv', () => {
  it('applies development defaults when only DATABASE_URL is provided', () => {
    const parsedEnv = parseEnv({ DATABASE_URL: localDatabaseUrl });

    expect(parsedEnv.NODE_ENV).toBe('development');
    expect(parsedEnv.PORT).toBe(3000);
    expect(parsedEnv.DATABASE_CONNECTION_TIMEOUT_MS).toBe(5_000);
    expect(parsedEnv.API_BODY_LIMIT_BYTES).toBe(102_400);
    expect(parsedEnv.WEB_ORIGIN).toBe('http://localhost:3001');
    expect(parsedEnv.TEST_OTP_CODE).toBe('0000');
  });

  it('parses database timeout and request body limit overrides', () => {
    const parsedEnv = parseEnv({
      DATABASE_URL: localDatabaseUrl,
      DATABASE_CONNECTION_TIMEOUT_MS: '2500',
      API_BODY_LIMIT_BYTES: '2048',
    });

    expect(parsedEnv.DATABASE_CONNECTION_TIMEOUT_MS).toBe(2_500);
    expect(parsedEnv.API_BODY_LIMIT_BYTES).toBe(2_048);
    expect(() =>
      parseEnv({ DATABASE_URL: localDatabaseUrl, API_BODY_LIMIT_BYTES: '10' }),
    ).toThrow();
    expect(() =>
      parseEnv({ DATABASE_URL: localDatabaseUrl, DATABASE_CONNECTION_TIMEOUT_MS: '0' }),
    ).toThrow();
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

  it('parses the optional OPENAPI_ENABLED flag and leaves it undefined by default', () => {
    expect(parseEnv({ DATABASE_URL: localDatabaseUrl }).OPENAPI_ENABLED).toBeUndefined();
    expect(
      parseEnv({ DATABASE_URL: localDatabaseUrl, OPENAPI_ENABLED: 'true' }).OPENAPI_ENABLED,
    ).toBe(true);
    expect(
      parseEnv({ DATABASE_URL: localDatabaseUrl, OPENAPI_ENABLED: 'false' }).OPENAPI_ENABLED,
    ).toBe(false);
    expect(() => parseEnv({ DATABASE_URL: localDatabaseUrl, OPENAPI_ENABLED: 'yes' })).toThrow();
  });

  it('keeps a default session secret, rejects a short secret and parses COOKIE_SECURE', () => {
    expect(parseEnv({ DATABASE_URL: localDatabaseUrl }).SESSION_SECRET).toHaveLength(38);
    expect(
      parseEnv({ DATABASE_URL: localDatabaseUrl, SESSION_SECRET: 'x'.repeat(32) }).SESSION_SECRET,
    ).toBe('x'.repeat(32));
    expect(() =>
      parseEnv({ DATABASE_URL: localDatabaseUrl, SESSION_SECRET: 'too-short' }),
    ).toThrow();
    expect(parseEnv({ DATABASE_URL: localDatabaseUrl }).COOKIE_SECURE).toBeUndefined();
    expect(parseEnv({ DATABASE_URL: localDatabaseUrl, COOKIE_SECURE: 'true' }).COOKIE_SECURE).toBe(
      true,
    );
    expect(parseEnv({ DATABASE_URL: localDatabaseUrl, COOKIE_SECURE: 'false' }).COOKIE_SECURE).toBe(
      false,
    );
  });

  it('parses webhook worker settings with safe defaults', () => {
    const defaultEnv = parseEnv({ DATABASE_URL: localDatabaseUrl });
    expect(defaultEnv.WEBHOOK_WORKER_ENABLED).toBeUndefined();
    expect(defaultEnv.WEBHOOK_WORKER_INTERVAL_MS).toBe(2_000);
    expect(defaultEnv.WEBHOOK_DELIVERY_TIMEOUT_MS).toBe(5_000);
    expect(defaultEnv.WEBHOOK_DELIVERY_BATCH_SIZE).toBe(10);
    const explicitEnv = parseEnv({
      DATABASE_URL: localDatabaseUrl,
      WEBHOOK_WORKER_ENABLED: 'false',
      WEBHOOK_WORKER_INTERVAL_MS: '500',
      WEBHOOK_DELIVERY_TIMEOUT_MS: '1500',
      WEBHOOK_DELIVERY_BATCH_SIZE: '5',
    });
    expect(explicitEnv.WEBHOOK_WORKER_ENABLED).toBe(false);
    expect(explicitEnv.WEBHOOK_WORKER_INTERVAL_MS).toBe(500);
    expect(explicitEnv.WEBHOOK_DELIVERY_TIMEOUT_MS).toBe(1500);
    expect(explicitEnv.WEBHOOK_DELIVERY_BATCH_SIZE).toBe(5);
    expect(() =>
      parseEnv({ DATABASE_URL: localDatabaseUrl, WEBHOOK_DELIVERY_BATCH_SIZE: '0' }),
    ).toThrow();
    expect(() =>
      parseEnv({ DATABASE_URL: localDatabaseUrl, WEBHOOK_WORKER_ENABLED: 'yes' }),
    ).toThrow();
  });
});
