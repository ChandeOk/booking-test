import { getMockEnv } from '../config/env';

/**
 * Renders the placeholder page of the mock external system.
 *
 * @returns Complete HTML document for `GET /`.
 * @remarks The page becomes interactive in stage 9 (webhook inbox and incoming events). See {@link http://localhost:3002/docs/getting-started#mock-external | Mock external system}.
 */
export function renderMockHomePage(): string {
  const mockEnv = getMockEnv();
  const apiBaseUrl = mockEnv.API_BASE_URL;

  return `<!doctype html>
<html lang="ru">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Mock внешняя система — Hall Booking</title>
    <style>
      :root { color-scheme: light; }
      body { margin: 0; font-family: system-ui, -apple-system, "Segoe UI", sans-serif; background: #f8fafc; color: #1e293b; }
      main { max-width: 720px; margin: 48px auto; padding: 0 24px; }
      .card { background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 24px; box-shadow: 0 4px 6px rgba(0, 0, 0, 0.05); }
      h1 { margin: 0 0 8px; font-size: 24px; }
      p { line-height: 1.55; color: #475569; }
      code { background: #e9eff8; border-radius: 6px; padding: 2px 6px; color: #1e293b; }
      .status { display: inline-block; margin-top: 8px; padding: 4px 10px; border-radius: 999px; background: #e9eff8; color: #2563eb; font-weight: 600; font-size: 14px; }
    </style>
  </head>
  <body>
    <main>
      <div class="card">
        <span class="status">Этап 1 — каркас сервиса</span>
        <h1>Mock внешняя система</h1>
        <p>
          Этот сервис имитирует внешнюю систему (например, CRM): в этапе 9 он будет принимать
          исходящие webhooks бронирований, вести журнал доставок и отправлять входящие события
          (смена статуса, отмена) в API платформы.
        </p>
        <p>
          Адрес API платформы: <code>${apiBaseUrl}</code>. Проверка состояния сервиса:
          <code>GET /health</code>.
        </p>
      </div>
    </main>
  </body>
</html>`;
}
