/**
 * Parses a `Cookie` request header into a name → value map.
 *
 * @param cookieHeader - Raw `Cookie` header value (`session=abc; theme=light`).
 * @returns Map of cookie names to decoded values; malformed pairs are skipped.
 * @remarks See {@link http://localhost:3002/docs/features/auth#session | Session cookie}.
 */
export function parseCookieHeader(cookieHeader: string | undefined): Record<string, string> {
  const cookies: Record<string, string> = {};
  if (cookieHeader === undefined || cookieHeader.trim() === '') {
    return cookies;
  }

  for (const cookiePair of cookieHeader.split(';')) {
    const separatorIndex = cookiePair.indexOf('=');
    if (separatorIndex <= 0) {
      continue;
    }
    const cookieName = cookiePair.slice(0, separatorIndex).trim();
    const rawCookieValue = cookiePair.slice(separatorIndex + 1).trim();
    if (cookieName === '') {
      continue;
    }
    try {
      cookies[cookieName] = decodeURIComponent(rawCookieValue);
    } catch {
      cookies[cookieName] = rawCookieValue;
    }
  }

  return cookies;
}
