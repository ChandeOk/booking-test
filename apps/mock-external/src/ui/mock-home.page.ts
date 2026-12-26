import type {
  IncomingActionLogEntry,
  IncomingActionType,
  MockBookingSummary,
  MockExternalSnapshot,
  WebhookInboxEntry,
} from '../store/mock-external.store';

const COMPOSE_WEBHOOK_URL = 'http://mock-external:3003/webhooks/booking';

const ACTION_LABELS: Record<IncomingActionType, string> = {
  completed: 'Завершить (completed)',
  no_show: 'Неявка (no_show)',
  cancel: 'Отменить из внешней системы',
};

function escapeHtml(rawValue: unknown): string {
  return String(rawValue ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatDateTime(isoInstant: string | null): string {
  if (isoInstant === null) {
    return '—';
  }
  const parsedDate = new Date(isoInstant);
  if (Number.isNaN(parsedDate.getTime())) {
    return isoInstant;
  }
  return `${new Intl.DateTimeFormat('ru-RU', {
    dateStyle: 'short',
    timeStyle: 'medium',
    timeZone: 'Europe/Moscow',
  }).format(parsedDate)} МСК`;
}

function formatAmount(totalAmount: number | null): string {
  if (totalAmount === null) {
    return '—';
  }
  return `${new Intl.NumberFormat('ru-RU').format(totalAmount / 100)} ₽`;
}

function formatJson(value: unknown): string {
  return JSON.stringify(value, null, 2) ?? 'null';
}

function renderSignatureBadge(signatureStatus: WebhookInboxEntry['signatureStatus']): string {
  switch (signatureStatus) {
    case 'valid':
      return '<span class="badge ok">подпись верна</span>';
    case 'invalid':
      return '<span class="badge bad">подпись неверна</span>';
    case 'unverified':
      return '<span class="badge muted">без проверки</span>';
  }
}

function renderReceiptBadge(receiptResult: WebhookInboxEntry['result']): string {
  switch (receiptResult) {
    case 'received':
      return '<span class="badge ok">принято</span>';
    case 'duplicate':
      return '<span class="badge warn">дубликат (duplicate)</span>';
    case 'invalid_signature':
      return '<span class="badge bad">не обработано (invalid)</span>';
  }
}

function renderHttpBadge(responseStatus: number | null, error: string | null): string {
  if (error !== null || responseStatus === null) {
    return '<span class="badge bad">ошибка сети</span>';
  }
  if (responseStatus >= 200 && responseStatus < 300) {
    return `<span class="badge ok">HTTP ${responseStatus}</span>`;
  }
  return `<span class="badge bad">HTTP ${responseStatus}</span>`;
}

function renderInboxTable(inbox: readonly WebhookInboxEntry[]): string {
  if (inbox.length === 0) {
    return '<p class="empty">Пока нет принятых событий. Настройте webhook-endpoint в админке и создайте, перенесите или отмените бронь.</p>';
  }
  const rows = inbox
    .map(
      (inboxEntry) => `<tr>
        <td class="nowrap">${escapeHtml(formatDateTime(inboxEntry.receivedAt))}</td>
        <td><code>${escapeHtml(inboxEntry.eventType)}</code></td>
        <td>${escapeHtml(inboxEntry.clientName ?? '—')}<br /><code class="small">${escapeHtml(inboxEntry.bookingId ?? '—')}</code></td>
        <td>${renderSignatureBadge(inboxEntry.signatureStatus)}</td>
        <td>${renderReceiptBadge(inboxEntry.result)}</td>
        <td>${inboxEntry.attempt}</td>
        <td><code class="small">${escapeHtml(inboxEntry.eventId)}</code></td>
        <td><details><summary>JSON</summary><pre>${escapeHtml(formatJson(inboxEntry.payload))}</pre></details></td>
      </tr>`,
    )
    .join('');
  return `<div class="table-wrap"><table>
    <thead><tr><th>Время</th><th>Тип</th><th>Бронь</th><th>Подпись</th><th>Результат</th><th>Попытка</th><th>Event ID</th><th>Payload</th></tr></thead>
    <tbody>${rows}</tbody></table></div>`;
}

function renderLatestActionBlock(
  bookingId: string,
  actionLogs: readonly IncomingActionLogEntry[],
): string {
  const latestAction = actionLogs.find((actionLog) => actionLog.bookingId === bookingId);
  if (latestAction === undefined) {
    return '';
  }
  const replayedBadge = latestAction.isReplayed
    ? ' <span class="badge ok">Idempotency-Replayed: true</span>'
    : '';
  const detailText =
    latestAction.error !== null
      ? escapeHtml(latestAction.error)
      : escapeHtml(formatJson(latestAction.responseBody));
  return `<div class="action-result">
    <p class="small">Последний ответ API: ${renderHttpBadge(latestAction.responseStatus, latestAction.error)}${replayedBadge}
      · <code>${escapeHtml(latestAction.requestMethod)} ${escapeHtml(latestAction.requestPath)}</code>
      · <code>Idempotency-Key: ${escapeHtml(latestAction.idempotencyKey)}</code></p>
    <details><summary>Ответ / ошибка</summary><pre>${detailText}</pre></details>
  </div>`;
}

function renderBookingCard(booking: MockBookingSummary, snapshot: MockExternalSnapshot): string {
  const escapedBookingId = escapeHtml(booking.bookingId);
  const encodedBookingId = encodeURIComponent(booking.bookingId);
  const lastAction = snapshot.lastActions[booking.bookingId];
  const replaySection =
    lastAction === undefined
      ? ''
      : `<div class="replay-row">
          <span class="small">Последний запрос: ${escapeHtml(ACTION_LABELS[lastAction.action])} · ключ
            <code>${escapeHtml(lastAction.idempotencyKey)}</code></span>
          <form method="post" action="/ui/bookings/${encodedBookingId}/replay" class="inline-form">
            <input type="hidden" name="mode" value="same" />
            <button type="submit" class="secondary">Повторить с тем же ключом</button>
          </form>
          <form method="post" action="/ui/bookings/${encodedBookingId}/replay" class="inline-form">
            <input type="hidden" name="mode" value="new" />
            <button type="submit" class="secondary">Отправить с новым ключом</button>
          </form>
        </div>`;
  return `<article class="booking">
    <div class="booking-head">
      <div>
        <strong>${escapeHtml(booking.clientName ?? 'Клиент без имени')}</strong>
        <span class="badge muted">${escapeHtml(booking.status)}</span>
      </div>
      <code class="small">${escapedBookingId}</code>
    </div>
    <p class="small">Интервал: ${escapeHtml(formatDateTime(booking.startsAt))} — ${escapeHtml(formatDateTime(booking.endsAt))}
      · сумма: ${escapeHtml(formatAmount(booking.totalAmount))}
      · последнее событие: <code>${escapeHtml(booking.lastEventType)}</code></p>
    <div class="actions-row">
      <form method="post" action="/ui/bookings/${encodedBookingId}/action" class="inline-form">
        <input type="hidden" name="action" value="completed" />
        <button type="submit">Завершить (completed)</button>
      </form>
      <form method="post" action="/ui/bookings/${encodedBookingId}/action" class="inline-form">
        <input type="hidden" name="action" value="no_show" />
        <button type="submit" class="secondary">Неявка (no_show)</button>
      </form>
      <form method="post" action="/ui/bookings/${encodedBookingId}/action" class="inline-form cancel-form">
        <input type="hidden" name="action" value="cancel" />
        <input type="text" name="reason" maxlength="500" placeholder="Причина отмены (необязательно)" />
        <button type="submit" class="danger">Отменить из внешней системы</button>
      </form>
    </div>
    ${replaySection}
    ${renderLatestActionBlock(booking.bookingId, snapshot.actionLogs)}
  </article>`;
}

function renderBookings(snapshot: MockExternalSnapshot): string {
  if (snapshot.bookings.length === 0) {
    return '<p class="empty">Полученных броней пока нет. Брони появятся после первого принятого webhook-события <code>booking.created</code>.</p>';
  }
  return snapshot.bookings.map((booking) => renderBookingCard(booking, snapshot)).join('');
}

function renderActionLogs(actionLogs: readonly IncomingActionLogEntry[]): string {
  if (actionLogs.length === 0) {
    return '<p class="empty">Исходящих событий ещё не было. Нажмите действие на карточке брони выше — запрос уйдёт в API платформы с заголовками <code>X-Api-Key</code> и <code>Idempotency-Key</code>.</p>';
  }
  const rows = actionLogs
    .map((actionLog) => {
      const replayBadge = actionLog.isReplayed
        ? '<span class="badge ok">replayed</span>'
        : '<span class="badge muted">—</span>';
      const responseContent =
        actionLog.error !== null
          ? escapeHtml(actionLog.error)
          : escapeHtml(formatJson(actionLog.responseBody));
      return `<tr>
        <td class="nowrap">${escapeHtml(formatDateTime(actionLog.performedAt))}</td>
        <td><code class="small">${escapeHtml(actionLog.bookingId)}</code></td>
        <td>${escapeHtml(actionLog.action)}</td>
        <td><code class="small">${escapeHtml(actionLog.idempotencyKey)}</code></td>
        <td>${renderHttpBadge(actionLog.responseStatus, actionLog.error)}</td>
        <td>${replayBadge}</td>
        <td><details><summary>Ответ</summary><pre>${responseContent}</pre></details></td>
      </tr>`;
    })
    .join('');
  return `<div class="table-wrap"><table>
    <thead><tr><th>Время</th><th>Бронь</th><th>Действие</th><th>Idempotency-Key</th><th>HTTP</th><th>Replayed</th><th>Ответ / ошибка</th></tr></thead>
    <tbody>${rows}</tbody></table></div>`;
}

/**
 * Renders the server-side HTML page of the mock external system.
 *
 * @param snapshot - Current in-memory settings, webhook inbox, received bookings and action log.
 * @returns Complete HTML document for `GET /` with connection settings form, webhook journal, booking action buttons,
 * replay buttons and API response log.
 * @remarks All dynamic values are HTML-escaped. See {@link http://localhost:3002/docs/integrations/mock-external#ui | Mock external UI}.
 */
export function renderMockHomePage(snapshot: MockExternalSnapshot): string {
  const { settings } = snapshot;
  return `<!doctype html>
<html lang="ru">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Mock внешняя система — Hall Booking</title>
    <style>
      :root { color-scheme: light; }
      * { box-sizing: border-box; }
      body { margin: 0; font-family: system-ui, -apple-system, "Segoe UI", sans-serif; background: #f8fafc; color: #1e293b; }
      main { max-width: 1120px; margin: 32px auto; padding: 0 20px 48px; display: flex; flex-direction: column; gap: 20px; }
      .card { background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 20px; box-shadow: 0 4px 6px rgba(0, 0, 0, 0.04); }
      h1 { margin: 8px 0; font-size: 24px; }
      h2 { margin: 0 0 12px; font-size: 18px; }
      p { line-height: 1.55; color: #475569; margin: 8px 0; }
      .small { font-size: 12px; color: #64748b; }
      code { background: #e9eff8; border-radius: 6px; padding: 1px 5px; color: #1e293b; font-size: 12px; }
      pre { background: #0f172a; color: #e2e8f0; border-radius: 8px; padding: 12px; overflow-x: auto; font-size: 12px; margin: 8px 0 0; max-height: 320px; }
      .status { display: inline-block; padding: 4px 10px; border-radius: 999px; background: #e9eff8; color: #2563eb; font-weight: 600; font-size: 13px; }
      .settings-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 12px; margin-top: 8px; }
      label { display: flex; flex-direction: column; gap: 4px; font-size: 13px; font-weight: 600; color: #334155; }
      input[type="text"], input[type="url"] { width: 100%; border: 1px solid #cbd5e1; border-radius: 8px; padding: 8px 10px; font-size: 14px; font-family: inherit; }
      button { border: 1px solid transparent; border-radius: 8px; padding: 7px 12px; font-size: 13px; font-weight: 600; cursor: pointer; background: #2563eb; color: #ffffff; }
      button.secondary { background: #ffffff; color: #2563eb; border-color: #bfdbfe; }
      button.danger { background: #dc2626; color: #ffffff; }
      button:hover { filter: brightness(0.96); }
      .inline-form { display: inline-flex; align-items: center; gap: 8px; margin: 0; }
      .actions-row { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }
      .cancel-form input[type="text"] { width: 220px; }
      .replay-row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-top: 10px; padding-top: 10px; border-top: 1px dashed #e2e8f0; }
      .booking { border: 1px solid #e2e8f0; border-radius: 10px; padding: 14px; margin-top: 12px; background: #fbfdff; }
      .booking-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; }
      .booking-head span.badge { margin-left: 8px; }
      .action-result { margin-top: 10px; padding: 10px; border-radius: 8px; background: #f1f5f9; }
      table { width: 100%; border-collapse: collapse; font-size: 13px; }
      th, td { text-align: left; padding: 8px 10px; border-bottom: 1px solid #e2e8f0; vertical-align: top; }
      th { font-size: 12px; text-transform: uppercase; letter-spacing: 0.03em; color: #64748b; background: #f8fafc; }
      .table-wrap { overflow-x: auto; }
      .nowrap { white-space: nowrap; }
      .badge { display: inline-block; padding: 2px 8px; border-radius: 999px; font-size: 12px; font-weight: 600; white-space: nowrap; }
      .badge.ok { background: #dcfce7; color: #15803d; }
      .badge.warn { background: #fef3c7; color: #b45309; }
      .badge.bad { background: #fee2e2; color: #b91c1c; }
      .badge.muted { background: #e2e8f0; color: #475569; }
      .empty { border: 1px dashed #cbd5e1; border-radius: 8px; padding: 14px; background: #f8fafc; }
      .footer-row { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; }
    </style>
  </head>
  <body>
    <main>
      <section class="card">
        <span class="status">Этап 9 — интеграции</span>
        <h1>Mock внешняя система</h1>
        <p>
          Сервис имитирует CRM: принимает исходящие webhooks бронирований, проверяет подпись
          <code>X-Webhook-Signature</code>, ведёт журнал доставок и отправляет входящие события
          (завершение, неявка, отмена) в API платформы с <code>X-Api-Key</code> и <code>Idempotency-Key</code>.
        </p>
        <p class="small">
          URL для webhook-endpoint в админке: <code>${escapeHtml(COMPOSE_WEBHOOK_URL)}</code>
          (внутри сети Docker Compose). API платформы: <code>${escapeHtml(settings.apiBaseUrl)}</code>.
          Проверка состояния: <code>GET /health</code>.
        </p>
      </section>

      <section class="card">
        <h2>Настройки подключения</h2>
        <p class="small">Значения по умолчанию задаются переменными окружения <code>API_BASE_URL</code>,
          <code>DEFAULT_API_KEY</code>, <code>DEFAULT_BUSINESS_ID</code>, <code>WEBHOOK_SECRET</code> и меняются здесь
          до перезапуска контейнера. Пустой секрет проверки подписи — подпись не проверяется (статус
          <code>unverified</code>).</p>
        <form method="post" action="/ui/settings">
          <div class="settings-grid">
            <label>URL API платформы
              <input type="url" name="apiBaseUrl" value="${escapeHtml(settings.apiBaseUrl)}" placeholder="http://api:3000" required />
            </label>
            <label>X-Api-Key
              <input type="text" name="apiKey" value="${escapeHtml(settings.apiKey)}" placeholder="hb_live_… (из админки)" />
            </label>
            <label>ID бизнеса
              <input type="text" name="businessId" value="${escapeHtml(settings.businessId)}" placeholder="UUID бизнеса из адреса админки" />
            </label>
            <label>Секрет проверки подписи
              <input type="text" name="webhookSecret" value="${escapeHtml(settings.webhookSecret)}" placeholder="whsec_… (из админки или seed)" />
            </label>
          </div>
          <p><button type="submit">Сохранить настройки</button></p>
        </form>
      </section>

      <section class="card">
        <h2>Принятые webhooks <span class="badge muted">${snapshot.inbox.length}</span></h2>
        ${renderInboxTable(snapshot.inbox)}
      </section>

      <section class="card">
        <h2>Полученные брони <span class="badge muted">${snapshot.bookings.length}</span></h2>
        ${renderBookings(snapshot)}
      </section>

      <section class="card">
        <h2>Исходящие события во внешнюю систему <span class="badge muted">${snapshot.actionLogs.length}</span></h2>
        ${renderActionLogs(snapshot.actionLogs)}
      </section>

      <section class="card footer-row">
        <p class="small">Журнал и настройки хранятся в памяти процесса и сбрасываются при перезапуске контейнера.</p>
        <form method="post" action="/ui/reset" class="inline-form">
          <button type="submit" class="secondary">Очистить журнал</button>
        </form>
      </section>
    </main>
  </body>
</html>`;
}
