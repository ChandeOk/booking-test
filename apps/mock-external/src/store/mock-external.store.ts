import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { getMockEnv } from '../config/env';
import { verifyMockWebhookSignature } from '../webhooks/webhook-signature';

/**
 * In-memory connection settings of the mock external system.
 *
 * @remarks Initialized from environment variables (`API_BASE_URL`, `DEFAULT_API_KEY`, `DEFAULT_BUSINESS_ID`, `WEBHOOK_SECRET`) and editable on the UI page. See {@link http://localhost:3002/docs/integrations/mock-external#setup | Mock external setup}.
 */
export interface ConnectionSettings {
  readonly apiBaseUrl: string;
  readonly apiKey: string;
  readonly businessId: string;
  readonly webhookSecret: string;
}

/**
 * Signature verification status of a received webhook delivery.
 *
 * @remarks `unverified` is used when no verification secret is configured. See {@link http://localhost:3002/docs/integrations/mock-external#ui | Mock external webhook inbox}.
 */
export type WebhookSignatureStatus = 'valid' | 'invalid' | 'unverified';

/**
 * Processing result of a received webhook delivery.
 *
 * @remarks `received` — accepted and reflected in the bookings list; `duplicate` — `X-Webhook-Id` was already received and is not processed again; `invalid_signature` — stored in the journal with an invalid signature and not processed. See {@link http://localhost:3002/docs/integrations/mock-external#ui | Mock external webhook inbox}.
 */
export type WebhookReceiptResult = 'received' | 'duplicate' | 'invalid_signature';

/**
 * Journal row of a single received webhook delivery.
 *
 * @remarks See {@link http://localhost:3002/docs/integrations/mock-external#ui | Mock external webhook inbox}.
 */
export interface WebhookInboxEntry {
  readonly id: string;
  readonly eventId: string;
  readonly eventType: string;
  readonly bookingId: string | null;
  readonly clientName: string | null;
  readonly payload: unknown;
  readonly signatureStatus: WebhookSignatureStatus;
  readonly result: WebhookReceiptResult;
  readonly attempt: number;
  readonly receivedAt: string;
}

/**
 * Latest known state of a booking received through webhooks.
 *
 * @remarks Updated from `booking.*` events and from successful incoming actions. See {@link http://localhost:3002/docs/integrations/mock-external#ui | Mock external webhook inbox}.
 */
export interface MockBookingSummary {
  readonly bookingId: string;
  readonly businessId: string | null;
  readonly clientName: string | null;
  readonly hallId: string | null;
  readonly startsAt: string | null;
  readonly endsAt: string | null;
  readonly status: string;
  readonly totalAmount: number | null;
  readonly lastEventType: string;
  readonly lastEventId: string;
  readonly updatedAt: string;
}

/**
 * Incoming action the mock external system can send to the platform API.
 *
 * @remarks `completed` and `no_show` go to `PATCH /api/integrations/v1/bookings/:id/status`; `cancel` goes to `POST /api/integrations/v1/bookings/:id/cancel`. See {@link http://localhost:3002/docs/integrations/incoming-api#endpoints | Incoming API endpoints}.
 */
export type IncomingActionType = 'completed' | 'no_show' | 'cancel';

/**
 * Request of an incoming action kept for replay with the same or a new `Idempotency-Key`.
 *
 * @remarks See {@link http://localhost:3002/docs/integrations/mock-external#ui | Mock external webhook inbox}.
 */
export interface IncomingActionRequest {
  readonly action: IncomingActionType;
  readonly bookingId: string;
  readonly reason: string | null;
  readonly idempotencyKey: string;
}

/**
 * Journal row of an incoming action sent from the mock UI to the platform API.
 *
 * @remarks See {@link http://localhost:3002/docs/integrations/mock-external#ui | Mock external webhook inbox}.
 */
export interface IncomingActionLogEntry {
  readonly id: string;
  readonly bookingId: string;
  readonly action: IncomingActionType;
  readonly idempotencyKey: string;
  readonly requestMethod: string;
  readonly requestPath: string;
  readonly requestBody: unknown;
  readonly responseStatus: number | null;
  readonly responseBody: unknown;
  readonly isReplayed: boolean;
  readonly error: string | null;
  readonly performedAt: string;
}

/**
 * Response of `POST /webhooks/booking`.
 *
 * @remarks See {@link http://localhost:3002/docs/integrations/mock-external#api | Mock external API}.
 */
export interface WebhookReceiptResponse {
  readonly status: WebhookReceiptResult;
  readonly eventId: string;
  readonly signatureStatus: WebhookSignatureStatus;
  readonly attempt: number;
}

/**
 * Render snapshot of the in-memory state for the UI page.
 *
 * @remarks See {@link http://localhost:3002/docs/integrations/mock-external#ui | Mock external webhook inbox}.
 */
export interface MockExternalSnapshot {
  readonly settings: ConnectionSettings;
  readonly inbox: readonly WebhookInboxEntry[];
  readonly bookings: readonly MockBookingSummary[];
  readonly actionLogs: readonly IncomingActionLogEntry[];
  readonly lastActions: Readonly<Record<string, IncomingActionRequest>>;
}

function asRecord(candidate: unknown): Record<string, unknown> {
  if (typeof candidate === 'object' && candidate !== null && !Array.isArray(candidate)) {
    return candidate as Record<string, unknown>;
  }
  return {};
}

function readString(record: Record<string, unknown>, propertyName: string): string | null {
  const propertyValue = record[propertyName];
  return typeof propertyValue === 'string' ? propertyValue : null;
}

function readNumber(record: Record<string, unknown>, propertyName: string): number | null {
  const propertyValue = record[propertyName];
  return typeof propertyValue === 'number' && Number.isFinite(propertyValue) ? propertyValue : null;
}

/**
 * In-memory store of the mock external system: connection settings, webhook inbox, received bookings and incoming
 * action log.
 *
 * @remarks Everything is stored in process memory (reset on container restart). Deliveries are deduplicated by
 * `X-Webhook-Id`: only the first delivery with a valid (or unverified) signature is processed; repeats are journaled
 * as `duplicate` and do not update bookings. Deliveries with an invalid signature are journaled as `invalid_signature`
 * and are not processed. See {@link http://localhost:3002/docs/integrations/mock-external | Mock external system}.
 */
@Injectable()
export class MockExternalStore {
  private settings: ConnectionSettings;
  private readonly inbox: WebhookInboxEntry[] = [];
  private readonly bookings = new Map<string, MockBookingSummary>();
  private readonly actionLogs: IncomingActionLogEntry[] = [];
  private readonly lastActions = new Map<string, IncomingActionRequest>();

  constructor() {
    const mockEnv = getMockEnv();
    this.settings = {
      apiBaseUrl: mockEnv.API_BASE_URL,
      apiKey: mockEnv.DEFAULT_API_KEY,
      businessId: mockEnv.DEFAULT_BUSINESS_ID,
      webhookSecret: mockEnv.WEBHOOK_SECRET,
    };
  }

  /**
   * Returns a copy of the current connection settings.
   *
   * @returns Base API URL, API key, business id and webhook verification secret.
   * @remarks See {@link http://localhost:3002/docs/integrations/mock-external#setup | Mock external setup}.
   */
  getSettings(): ConnectionSettings {
    return { ...this.settings };
  }

  /**
   * Replaces the in-memory connection settings from the UI form.
   *
   * @param nextSettings - New settings; string values are trimmed and trailing slashes of the API URL removed.
   * @remarks The base API URL falls back to the current value when blank. See {@link http://localhost:3002/docs/integrations/mock-external#setup | Mock external setup}.
   */
  updateSettings(nextSettings: ConnectionSettings): void {
    const trimmedApiBaseUrl = nextSettings.apiBaseUrl.trim().replace(/\/+$/, '');
    this.settings = {
      apiBaseUrl: trimmedApiBaseUrl === '' ? this.settings.apiBaseUrl : trimmedApiBaseUrl,
      apiKey: nextSettings.apiKey.trim(),
      businessId: nextSettings.businessId.trim(),
      webhookSecret: nextSettings.webhookSecret.trim(),
    };
  }

  /**
   * Receives one webhook delivery: verifies the signature, deduplicates by `X-Webhook-Id` and updates the bookings view.
   *
   * @param receiptInput - Exact raw body, parsed payload, header values `X-Webhook-Id`, `X-Webhook-Timestamp` and `X-Webhook-Signature`.
   * @returns Receipt result (`received`, `duplicate` or `invalid_signature`), event id, signature status and the 1-based attempt number for this event id.
   * @remarks An already received event id is never processed twice; an invalid signature is journaled but not processed, and a later valid delivery with the same event id can still be accepted. See {@link http://localhost:3002/docs/integrations/mock-external#ui | Mock external webhook inbox}.
   */
  receiveWebhook(receiptInput: {
    readonly rawBody: string;
    readonly payload: unknown;
    readonly eventIdHeader?: string;
    readonly timestampHeader?: string;
    readonly signatureHeader?: string;
  }): WebhookReceiptResponse {
    const payloadRecord = asRecord(receiptInput.payload);
    const bookingRecord = asRecord(asRecord(payloadRecord.data).booking);
    const eventId =
      receiptInput.eventIdHeader?.trim() || readString(payloadRecord, 'id') || randomUUID();
    const eventType = readString(payloadRecord, 'type') ?? 'unknown';
    const bookingId = readString(bookingRecord, 'id');
    const clientName = readString(bookingRecord, 'clientName');
    const receivedAt = new Date().toISOString();

    let signatureStatus: WebhookSignatureStatus = 'unverified';
    if (this.settings.webhookSecret !== '') {
      const isSignatureValid =
        receiptInput.timestampHeader !== undefined &&
        receiptInput.signatureHeader !== undefined &&
        verifyMockWebhookSignature(
          this.settings.webhookSecret,
          receiptInput.timestampHeader,
          receiptInput.rawBody,
          receiptInput.signatureHeader,
        );
      signatureStatus = isSignatureValid ? 'valid' : 'invalid';
    }

    const previousEntries = this.inbox.filter((entry) => entry.eventId === eventId);
    const attempt = previousEntries.length + 1;
    const hasBeenReceived = previousEntries.some((entry) => entry.result === 'received');
    let result: WebhookReceiptResult = 'received';
    if (hasBeenReceived) {
      result = 'duplicate';
    } else if (signatureStatus === 'invalid') {
      result = 'invalid_signature';
    }

    this.inbox.push({
      id: randomUUID(),
      eventId,
      eventType,
      bookingId,
      clientName,
      payload: receiptInput.payload,
      signatureStatus,
      result,
      attempt,
      receivedAt,
    });

    if (result === 'received' && bookingId !== null) {
      const existingBooking = this.bookings.get(bookingId);
      this.bookings.set(bookingId, {
        bookingId,
        businessId: readString(bookingRecord, 'businessId'),
        clientName: clientName ?? existingBooking?.clientName ?? null,
        hallId: readString(bookingRecord, 'hallId'),
        startsAt: readString(bookingRecord, 'startsAt'),
        endsAt: readString(bookingRecord, 'endsAt'),
        status: readString(bookingRecord, 'status') ?? 'unknown',
        totalAmount: readNumber(bookingRecord, 'totalAmount'),
        lastEventType: eventType,
        lastEventId: eventId,
        updatedAt: readString(payloadRecord, 'occurredAt') ?? receivedAt,
      });
    }

    return { status: result, eventId, signatureStatus, attempt };
  }

  /**
   * Lists webhook inbox journal rows, newest first.
   *
   * @returns Journal entries with event, signature status, result and attempt number.
   * @remarks See {@link http://localhost:3002/docs/integrations/mock-external#ui | Mock external webhook inbox}.
   */
  listInbox(): WebhookInboxEntry[] {
    return [...this.inbox].reverse();
  }

  /**
   * Lists bookings received through webhooks, most recently updated first.
   *
   * @returns Booking summaries reflecting the latest received event or successful incoming action.
   * @remarks See {@link http://localhost:3002/docs/integrations/mock-external#ui | Mock external webhook inbox}.
   */
  listBookings(): MockBookingSummary[] {
    return [...this.bookings.values()].sort((leftBooking, rightBooking) =>
      rightBooking.updatedAt.localeCompare(leftBooking.updatedAt),
    );
  }

  /**
   * Remembers the last incoming action request of a booking for replay actions.
   *
   * @param actionRequest - Action, booking id, optional reason and the `Idempotency-Key` used.
   * @remarks See {@link http://localhost:3002/docs/integrations/mock-external#ui | Mock external webhook inbox}.
   */
  setLastAction(actionRequest: IncomingActionRequest): void {
    this.lastActions.set(actionRequest.bookingId, actionRequest);
  }

  /**
   * Returns the last incoming action request of a booking.
   *
   * @param bookingId - Booking id.
   * @returns Last action request or `undefined` when no action was sent for the booking yet.
   * @remarks See {@link http://localhost:3002/docs/integrations/mock-external#ui | Mock external webhook inbox}.
   */
  getLastAction(bookingId: string): IncomingActionRequest | undefined {
    return this.lastActions.get(bookingId);
  }

  /**
   * Appends an incoming action result to the log and updates the booking status from a successful API response.
   *
   * @param actionLogEntry - Request details, response status, response body, replay flag and error.
   * @remarks See {@link http://localhost:3002/docs/integrations/mock-external#ui | Mock external webhook inbox}.
   */
  recordActionLog(actionLogEntry: IncomingActionLogEntry): void {
    this.actionLogs.push(actionLogEntry);
    const responseRecord = asRecord(actionLogEntry.responseBody);
    const bookingRecord = asRecord(responseRecord.booking);
    const responseStatus = readString(bookingRecord, 'status');
    const existingBooking = this.bookings.get(actionLogEntry.bookingId);
    if (
      actionLogEntry.responseStatus === 200 &&
      responseStatus !== null &&
      existingBooking !== undefined
    ) {
      this.bookings.set(actionLogEntry.bookingId, {
        ...existingBooking,
        status: responseStatus,
        updatedAt: actionLogEntry.performedAt,
      });
    }
  }

  /**
   * Lists incoming action log rows, newest first.
   *
   * @returns Log entries with request, API response status, replay flag and error.
   * @remarks See {@link http://localhost:3002/docs/integrations/mock-external#ui | Mock external webhook inbox}.
   */
  listActionLogs(): IncomingActionLogEntry[] {
    return [...this.actionLogs].reverse();
  }

  /**
   * Clears the webhook inbox, received bookings, action log and last actions; connection settings are kept.
   *
   * @remarks Used by the «Очистить журнал» button. See {@link http://localhost:3002/docs/integrations/mock-external#ui | Mock external webhook inbox}.
   */
  clearJournal(): void {
    this.inbox.length = 0;
    this.bookings.clear();
    this.actionLogs.length = 0;
    this.lastActions.clear();
  }

  /**
   * Returns a snapshot of all in-memory state for server-side rendering of the UI page.
   *
   * @returns Settings, inbox, bookings, action log and last actions per booking.
   * @remarks See {@link http://localhost:3002/docs/integrations/mock-external#ui | Mock external webhook inbox}.
   */
  snapshot(): MockExternalSnapshot {
    return {
      settings: this.getSettings(),
      inbox: this.listInbox(),
      bookings: this.listBookings(),
      actionLogs: this.listActionLogs(),
      lastActions: Object.fromEntries(this.lastActions),
    };
  }
}
