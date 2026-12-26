import { randomUUID } from 'node:crypto';
import { Body, Controller, Get, Header, HttpStatus, Param, Post, Redirect } from '@nestjs/common';
import { IncomingClientService } from '../integrations/incoming-client.service';
import { IncomingActionType, MockExternalStore } from '../store/mock-external.store';
import { renderMockHomePage } from './mock-home.page';

function readFormText(formValue: unknown): string | undefined {
  return typeof formValue === 'string' ? formValue : undefined;
}

function parseIncomingAction(rawAction: unknown): IncomingActionType | null {
  if (rawAction === 'completed' || rawAction === 'no_show' || rawAction === 'cancel') {
    return rawAction;
  }
  return null;
}

/**
 * Server-rendered UI controller of the mock external system.
 *
 * @remarks `GET /` renders the connection settings form, the webhook inbox journal, received bookings with action
 * buttons and the incoming action log. Form posts update in-memory state or send incoming actions to the platform API
 * and redirect back to `/` (`303 See Other`). See {@link http://localhost:3002/docs/integrations/mock-external#ui | Mock external UI}.
 */
@Controller()
export class UiController {
  constructor(
    private readonly mockExternalStore: MockExternalStore,
    private readonly incomingClientService: IncomingClientService,
  ) {}

  /**
   * Renders the mock external system page from the current in-memory state.
   *
   * @returns HTML document with settings, webhook journal, bookings and action log.
   * @remarks See {@link http://localhost:3002/docs/integrations/mock-external#ui | Mock external UI}.
   */
  @Get()
  @Header('Content-Type', 'text/html; charset=utf-8')
  renderHome(): string {
    return renderMockHomePage(this.mockExternalStore.snapshot());
  }

  /**
   * Updates in-memory connection settings from the settings form and redirects to `/`.
   *
   * @param formBody - Form fields `apiBaseUrl`, `apiKey`, `businessId`, `webhookSecret`.
   * @remarks Blank fields keep their current values. See {@link http://localhost:3002/docs/integrations/mock-external#setup | Mock external setup}.
   */
  @Post('ui/settings')
  @Redirect('/', HttpStatus.SEE_OTHER)
  updateSettings(@Body() formBody: Record<string, unknown>): void {
    const currentSettings = this.mockExternalStore.getSettings();
    this.mockExternalStore.updateSettings({
      apiBaseUrl: readFormText(formBody.apiBaseUrl) ?? currentSettings.apiBaseUrl,
      apiKey: readFormText(formBody.apiKey) ?? currentSettings.apiKey,
      businessId: readFormText(formBody.businessId) ?? currentSettings.businessId,
      webhookSecret: readFormText(formBody.webhookSecret) ?? currentSettings.webhookSecret,
    });
  }

  /**
   * Sends a new incoming action for a booking with a fresh `Idempotency-Key` and redirects to `/`.
   *
   * @param bookingId - Booking id from the route.
   * @param formBody - Form fields `action` (`completed`, `no_show`, `cancel`) and optional `reason`.
   * @remarks The request and its API response are appended to the action log; the last action is kept for replay. See {@link http://localhost:3002/docs/integrations/mock-external#ui | Mock external UI}.
   */
  @Post('ui/bookings/:bookingId/action')
  @Redirect('/', HttpStatus.SEE_OTHER)
  async runAction(
    @Param('bookingId') bookingId: string,
    @Body() formBody: Record<string, unknown>,
  ): Promise<void> {
    const action = parseIncomingAction(formBody.action);
    if (action === null) {
      return;
    }
    const reasonText = readFormText(formBody.reason) ?? '';
    const actionRequest = {
      action,
      bookingId,
      reason: reasonText.trim() === '' ? null : reasonText,
      idempotencyKey: `mock-${randomUUID()}`,
    };
    this.mockExternalStore.setLastAction(actionRequest);
    const actionLogEntry = await this.incomingClientService.performAction(actionRequest);
    this.mockExternalStore.recordActionLog(actionLogEntry);
  }

  /**
   * Replays the last incoming action of a booking with the same or a new `Idempotency-Key` and redirects to `/`.
   *
   * @param bookingId - Booking id from the route.
   * @param formBody - Form field `mode`: `same` (same key and body → stored response replay) or `new` (new key → repeat event).
   * @remarks Does nothing when no action was sent for the booking yet. See {@link http://localhost:3002/docs/integrations/mock-external#ui | Mock external UI}.
   */
  @Post('ui/bookings/:bookingId/replay')
  @Redirect('/', HttpStatus.SEE_OTHER)
  async replayAction(
    @Param('bookingId') bookingId: string,
    @Body() formBody: Record<string, unknown>,
  ): Promise<void> {
    const lastAction = this.mockExternalStore.getLastAction(bookingId);
    if (lastAction === undefined) {
      return;
    }
    const replayMode = formBody.mode === 'new' ? 'new' : 'same';
    const actionRequest = {
      ...lastAction,
      idempotencyKey: replayMode === 'new' ? `mock-${randomUUID()}` : lastAction.idempotencyKey,
    };
    this.mockExternalStore.setLastAction(actionRequest);
    const actionLogEntry = await this.incomingClientService.performAction(actionRequest);
    this.mockExternalStore.recordActionLog(actionLogEntry);
  }

  /**
   * Clears the webhook inbox, bookings, action log and last actions and redirects to `/`.
   *
   * @remarks Connection settings are kept. See {@link http://localhost:3002/docs/integrations/mock-external#ui | Mock external UI}.
   */
  @Post('ui/reset')
  @Redirect('/', HttpStatus.SEE_OTHER)
  resetJournal(): void {
    this.mockExternalStore.clearJournal();
  }
}
