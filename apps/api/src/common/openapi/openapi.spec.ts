import { describe, expect, it } from 'vitest';
import { isOpenApiEnabled } from './openapi';

describe('isOpenApiEnabled', () => {
  it('is enabled outside production by default', () => {
    expect(isOpenApiEnabled({ NODE_ENV: 'development' })).toBe(true);
    expect(isOpenApiEnabled({ NODE_ENV: 'test' })).toBe(true);
  });

  it('is disabled in production by default', () => {
    expect(isOpenApiEnabled({ NODE_ENV: 'production' })).toBe(false);
  });

  it('respects an explicit OPENAPI_ENABLED flag', () => {
    expect(isOpenApiEnabled({ NODE_ENV: 'production', OPENAPI_ENABLED: true })).toBe(true);
    expect(isOpenApiEnabled({ NODE_ENV: 'development', OPENAPI_ENABLED: false })).toBe(false);
  });
});
