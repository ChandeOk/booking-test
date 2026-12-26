import { Body, Controller, Headers, HttpCode, HttpStatus, Post, Req } from '@nestjs/common';
import { MockExternalStore, type WebhookReceiptResponse } from '../store/mock-external.store';

/**
 * Minimal request shape needed for raw-body signature verification.
 *
 * @remarks Nest registers `request.rawBody` when the app is created with `{ rawBody: true }`. See {@link http://localhost:3002/docs/integrations/mock-external#api | Mock external API}.
 */
export interface RawWebhookRequest {
  readonly rawBody?: Buffer;
  readonly body?: unknown;
}

/**
 * Webhook inbox controller of the mock external system.
 *
 * @remarks `POST /webhooks/booking` accepts outgoing platform events, verifies the HMAC-SHA256 signature over
 * `X-Webhook-Timestamp + "." + rawBody`, deduplicates by `X-Webhook-Id` and journals every delivery. See
 * {@link http://localhost:3002/docs/integrations/mock-external#api | Mock external API}.
 */
@Controller('webhooks')
export class WebhooksController {
  constructor(private readonly mockExternalStore: MockExternalStore) {}

  /**
   * `POST /webhooks/booking` — receives one outgoing booking webhook delivery.
   *
   * @param request - Request with the raw body buffer attached by Nest.
   * @param eventIdHeader - `X-Webhook-Id` header value.
   * @param timestampHeader - `X-Webhook-Timestamp` header value.
   * @param signatureHeader - `X-Webhook-Signature` header value.
   * @returns `{ status, eventId, signatureStatus, attempt }` with `200 OK`: `received`, `duplicate` or `invalid_signature`.
   * @remarks Invalid signatures are journaled with status `invalid` and are not processed; duplicates are journaled as `duplicate` and do not update bookings. See {@link http://localhost:3002/docs/integrations/mock-external#ui | Mock external webhook inbox}.
   */
  @Post('booking')
  @HttpCode(HttpStatus.OK)
  receiveBookingWebhook(
    @Req() request: RawWebhookRequest,
    @Body() body: unknown,
    @Headers('x-webhook-id') eventIdHeader?: string,
    @Headers('x-webhook-timestamp') timestampHeader?: string,
    @Headers('x-webhook-signature') signatureHeader?: string,
  ): WebhookReceiptResponse {
    const rawBody = request.rawBody?.toString('utf8') ?? JSON.stringify(body ?? {});
    return this.mockExternalStore.receiveWebhook({
      rawBody,
      payload: body ?? null,
      eventIdHeader,
      timestampHeader,
      signatureHeader,
    });
  }
}
