import { describe, expect, it } from 'vitest';
import { parseCookieHeader } from './cookie-header';

describe('parseCookieHeader', () => {
  it('returns an empty map for a missing or blank header', () => {
    expect(parseCookieHeader(undefined)).toEqual({});
    expect(parseCookieHeader('')).toEqual({});
    expect(parseCookieHeader('   ')).toEqual({});
  });

  it('parses multiple cookies and decodes values', () => {
    expect(parseCookieHeader('session=abc.def.ghi; theme=light; note=hello%20world')).toEqual({
      session: 'abc.def.ghi',
      theme: 'light',
      note: 'hello world',
    });
  });

  it('skips malformed pairs and keeps raw values with broken percent-encoding', () => {
    expect(parseCookieHeader('=noname; broken; session=100%ZZ; flag=1')).toEqual({
      session: '100%ZZ',
      flag: '1',
    });
  });
});
