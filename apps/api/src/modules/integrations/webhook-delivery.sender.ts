import { Injectable } from '@nestjs/common';

/**
 * HTTP request of one webhook delivery attempt.
 *
 * @remarks See {@link http://localhost:3002/docs/integrations/outgoing-webhooks#retries | Webhook retries}.
 */
export interface WebhookDeliveryRequest {
  readonly url: string;
  readonly headers: Record<string, string>;
  readonly body: string;
  readonly timeoutMs: number;
}

/**
 * Outcome of one webhook delivery attempt.
 *
 * @remarks `status` is the HTTP status for HTTP responses and `null` for network or timeout errors; `error` is `null` on success. See {@link http://localhost:3002/docs/integrations/outgoing-webhooks#retries | Webhook retries}.
 */
export interface WebhookDeliveryResponse {
  readonly isSuccess: boolean;
  readonly status: number | null;
  readonly error: string | null;
}

/**
 * Sends a single webhook HTTP POST with a hard timeout.
 *
 * @remarks Uses the global `fetch` with `AbortSignal.timeout(timeoutMs)`; any `2xx` is a successful delivery, other
 * statuses and network/timeout errors are reported back to the worker for retry scheduling. Implemented as a provider
 * so the worker can be unit-tested with a fake sender. See
 * {@link http://localhost:3002/docs/integrations/outgoing-webhooks#retries | Webhook retries}.
 */
@Injectable()
export class WebhookDeliverySender {
  /**
   * Posts the signed event body to the endpoint URL.
   *
   * @param deliveryRequest - Target URL, headers (including signature), raw JSON body and timeout in milliseconds.
   * @returns Success flag, HTTP status (or `null`) and error description (or `null`).
   * @remarks Timeouts and network errors never throw; they are returned as `{ isSuccess: false, status: null, error }`. See {@link http://localhost:3002/docs/integrations/outgoing-webhooks#retries | Webhook retries}.
   */
  async send(deliveryRequest: WebhookDeliveryRequest): Promise<WebhookDeliveryResponse> {
    try {
      const httpResponse = await fetch(deliveryRequest.url, {
        method: 'POST',
        headers: deliveryRequest.headers,
        body: deliveryRequest.body,
        signal: AbortSignal.timeout(deliveryRequest.timeoutMs),
      });
      if (httpResponse.status >= 200 && httpResponse.status < 300) {
        return { isSuccess: true, status: httpResponse.status, error: null };
      }
      return {
        isSuccess: false,
        status: httpResponse.status,
        error: `HTTP ${httpResponse.status}`,
      };
    } catch (error) {
      const errorName = error instanceof Error ? error.name : '';
      if (errorName === 'TimeoutError' || errorName === 'AbortError') {
        return {
          isSuccess: false,
          status: null,
          error: `Request timed out after ${deliveryRequest.timeoutMs} ms`,
        };
      }
      const errorMessage = error instanceof Error ? error.message : String(error);
      return { isSuccess: false, status: null, error: `Network error: ${errorMessage}` };
    }
  }
}
