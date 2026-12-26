const SAFE_HTTP_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Result of checking whether a mutation request comes from an allowed origin.
 *
 * @remarks `rejected_cross_site` is set by Fetch Metadata (`Sec-Fetch-Site: cross-site`), `rejected_origin` by a
 * mismatching or malformed `Origin`/`Referer` header. See {@link http://localhost:3002/docs/architecture/security#origin-check | Origin check}.
 */
export type MutationOriginDecision = 'allowed' | 'rejected_cross_site' | 'rejected_origin';

/**
 * Input of {@link decideMutationOrigin}.
 *
 * @remarks Headers are passed as raw strings so the pure decision can be tested without Express. See {@link http://localhost:3002/docs/architecture/security#origin-check | Origin check}.
 */
export interface MutationOriginInput {
  readonly method: string;
  readonly originHeader?: string | undefined;
  readonly refererHeader?: string | undefined;
  readonly secFetchSiteHeader?: string | undefined;
  readonly allowedOrigins: readonly string[];
  readonly requestOrigin: string | null;
}

/**
 * Normalizes an origin or URL to the serialized `scheme://host[:port]` origin.
 *
 * @param rawOrigin - Raw `Origin` header, `Referer` URL or configured origin.
 * @returns Normalized origin or `null` when the value is blank or not a valid absolute URL.
 * @remarks See {@link http://localhost:3002/docs/architecture/security#origin-check | Origin check}.
 */
export function normalizeOrigin(rawOrigin: string | undefined | null): string | null {
  const trimmedOrigin = rawOrigin?.trim() ?? '';
  if (trimmedOrigin === '') {
    return null;
  }
  try {
    const parsedUrl = new URL(trimmedOrigin);
    if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
      return null;
    }
    return parsedUrl.origin;
  } catch {
    return null;
  }
}

/**
 * Decides whether a mutation request is same-origin or allowed by the configured web origin.
 *
 * @param input - HTTP method, `Origin`, `Referer` and `Sec-Fetch-Site` headers, configured allowed origins and the API request origin.
 * @returns `allowed` for safe methods, non-browser clients without browser origin headers and matching origins; otherwise a rejection reason.
 * @remarks Safe methods pass; mutations with `Sec-Fetch-Site: cross-site` or a mismatching/malformed `Origin`/`Referer`
 * are rejected. Requests without `Origin` and `Referer` (curl, server-to-server integrations) are allowed and are still
 * protected by `SameSite=Lax` cookies and API keys. See
 * {@link http://localhost:3002/docs/architecture/security#origin-check | Origin check}.
 */
export function decideMutationOrigin(input: MutationOriginInput): MutationOriginDecision {
  if (SAFE_HTTP_METHODS.has(input.method.toUpperCase())) {
    return 'allowed';
  }
  if (input.secFetchSiteHeader?.trim().toLowerCase() === 'cross-site') {
    return 'rejected_cross_site';
  }

  const allowedOriginSet = new Set<string>();
  for (const candidateOrigin of input.allowedOrigins) {
    const normalizedCandidate = normalizeOrigin(candidateOrigin);
    if (normalizedCandidate !== null) {
      allowedOriginSet.add(normalizedCandidate);
    }
  }
  if (input.requestOrigin !== null) {
    allowedOriginSet.add(input.requestOrigin);
  }

  const rawOriginHeader = input.originHeader?.trim() ?? '';
  if (rawOriginHeader !== '') {
    const normalizedOrigin = normalizeOrigin(rawOriginHeader);
    if (normalizedOrigin === null || !allowedOriginSet.has(normalizedOrigin)) {
      return 'rejected_origin';
    }
    return 'allowed';
  }

  const rawRefererHeader = input.refererHeader?.trim() ?? '';
  if (rawRefererHeader !== '') {
    const normalizedRefererOrigin = normalizeOrigin(rawRefererHeader);
    if (normalizedRefererOrigin === null || !allowedOriginSet.has(normalizedRefererOrigin)) {
      return 'rejected_origin';
    }
    return 'allowed';
  }

  return 'allowed';
}
