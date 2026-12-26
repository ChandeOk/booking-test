import { apiErrorSchema } from '@booking/contracts';

/**
 * Error thrown by {@link apiFetch} with the machine-readable API error code, HTTP status and details.
 *
 * @remarks See {@link http://localhost:3002/docs/features/auth#frontend | Auth frontend}.
 */
export class ApiRequestError extends Error {
  readonly code: string;
  readonly status: number;
  readonly details: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

/**
 * Performs a JSON request to the same-origin `/api` backend and converts error envelopes into {@link ApiRequestError}.
 *
 * @param path - Request path starting with `/api`.
 * @param init - Optional fetch options (method, body, headers).
 * @returns Parsed JSON response; `undefined` for `204 No Content`.
 * @throws {ApiRequestError} With the API error code when the response is not ok, or `NETWORK_ERROR` when the API is unreachable.
 * @remarks Cookies are sent same-origin, so the httpOnly `session` cookie works without CORS. See {@link http://localhost:3002/docs/features/auth#frontend | Auth frontend}.
 */
export async function apiFetch<TResponse>(
  path: string,
  init: RequestInit = {},
): Promise<TResponse> {
  let response: Response;
  try {
    response = await fetch(path, {
      credentials: 'same-origin',
      ...init,
      headers: {
        Accept: 'application/json',
        ...(init.body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...init.headers,
      },
    });
  } catch {
    throw new ApiRequestError(0, 'NETWORK_ERROR', 'API is unreachable');
  }

  if (response.status === 204) {
    return undefined as TResponse;
  }

  const responseText = await response.text();
  let responseBody: unknown;
  if (responseText !== '') {
    try {
      responseBody = JSON.parse(responseText);
    } catch {
      responseBody = undefined;
    }
  }

  if (!response.ok) {
    const parsedError = apiErrorSchema.safeParse(responseBody);
    if (parsedError.success) {
      throw new ApiRequestError(
        response.status,
        parsedError.data.code,
        parsedError.data.message,
        parsedError.data.details,
      );
    }
    throw new ApiRequestError(response.status, 'UNKNOWN_ERROR', 'Request failed');
  }

  return responseBody as TResponse;
}
