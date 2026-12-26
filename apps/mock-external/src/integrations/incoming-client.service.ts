import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import {
  type IncomingActionLogEntry,
  type IncomingActionRequest,
  MockExternalStore,
} from '../store/mock-external.store';

const INCOMING_REQUEST_TIMEOUT_MS = 5_000;

/**
 * HTTP client that sends incoming booking actions from the mock external system to the platform API.
 *
 * @remarks Uses the connection settings from {@link MockExternalStore}: `apiBaseUrl`, `apiKey` (`X-Api-Key`) and the
 * `Idempotency-Key` of the request. The platform API response status, body and `Idempotency-Replayed` header are
 * returned for display in the UI log. See {@link http://localhost:3002/docs/integrations/mock-external#ui | Mock external UI}.
 */
@Injectable()
export class IncomingClientService {
  constructor(private readonly mockExternalStore: MockExternalStore) {}

  /**
   * Sends a status change or cancellation to the platform API.
   *
   * @param actionRequest - Action (`completed`, `no_show` or `cancel`), booking id, optional cancel reason and `Idempotency-Key`.
   * @returns Action log entry with request details, response status/body, replay flag or error description.
   * @remarks Network errors and timeouts are returned in `error` and never thrown. See {@link http://localhost:3002/docs/integrations/incoming-api#endpoints | Incoming API endpoints}.
   */
  async performAction(actionRequest: IncomingActionRequest): Promise<IncomingActionLogEntry> {
    const settings = this.mockExternalStore.getSettings();
    const baseUrl = settings.apiBaseUrl.replace(/\/+$/, '');
    const isCancel = actionRequest.action === 'cancel';
    const requestMethod = isCancel ? 'POST' : 'PATCH';
    const encodedBookingId = encodeURIComponent(actionRequest.bookingId);
    const requestPath = isCancel
      ? `/api/integrations/v1/bookings/${encodedBookingId}/cancel`
      : `/api/integrations/v1/bookings/${encodedBookingId}/status`;
    const trimmedReason = actionRequest.reason?.trim() ?? '';
    let requestBody: Record<string, unknown> = { status: actionRequest.action };
    if (isCancel) {
      requestBody = trimmedReason === '' ? {} : { reason: trimmedReason };
    }
    const performedAt = new Date().toISOString();
    const baseLogEntry = {
      id: randomUUID(),
      bookingId: actionRequest.bookingId,
      action: actionRequest.action,
      idempotencyKey: actionRequest.idempotencyKey,
      requestMethod,
      requestPath,
      requestBody,
      performedAt,
    };

    const trimmedApiKey = settings.apiKey.trim();
    if (trimmedApiKey === '') {
      return {
        ...baseLogEntry,
        responseStatus: null,
        responseBody: null,
        isReplayed: false,
        error: 'Не задан X-Api-Key: укажите ключ в настройках подключения.',
      };
    }

    try {
      const apiResponse = await fetch(`${baseUrl}${requestPath}`, {
        method: requestMethod,
        headers: {
          'Content-Type': 'application/json',
          'X-Api-Key': trimmedApiKey,
          'Idempotency-Key': actionRequest.idempotencyKey,
        },
        body: JSON.stringify(requestBody),
        signal: AbortSignal.timeout(INCOMING_REQUEST_TIMEOUT_MS),
      });
      const responseText = await apiResponse.text();
      let responseBody: unknown = responseText;
      if (responseText === '') {
        responseBody = null;
      } else {
        try {
          responseBody = JSON.parse(responseText);
        } catch {
          responseBody = responseText;
        }
      }
      return {
        ...baseLogEntry,
        responseStatus: apiResponse.status,
        responseBody,
        isReplayed: apiResponse.headers.get('idempotency-replayed') === 'true',
        error: null,
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      return {
        ...baseLogEntry,
        responseStatus: null,
        responseBody: null,
        isReplayed: false,
        error: errorMessage,
      };
    }
  }
}
