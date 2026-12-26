# Флоу проверки приложения Hall Booking

Практический чек-лист для проверки прототипа целиком: от чистого запуска и unit-тестов до
админского и клиентского сценариев, интеграций, негативных проверок и UX. Рассчитан на проверяющего
без доступа к внутреннему контексту разработки.

- **Когда использовать:** приёмка этапа, регрессия после изменений, демонстрация заказчику.
- **Формат:** идём сверху вниз, отмечаем шаги `[x]`; для каждого шага указан ожидаемый результат.
- **Связанные документы:** [README.md](./README.md), `ROADMAP.md`, Fumadocs
  `http://localhost:3002/docs/testing` (подробные таблицы smoke/гонок/безопасности), `REVS.md`.
- **Окружение:** локальный Docker Compose, дата примеров — 29.12.2026 (вторник), таймзона бизнеса
  `Europe/Moscow` (UTC+3).

## Легенда и роли

| Роль                               | Телефон                     | Назначение                                                         |
| ---------------------------------- | --------------------------- | ------------------------------------------------------------------ |
| Владелец Demo Studio (seed)        | `+7 900 000-00-01`          | админка, настройки, залы, тарифы, календарь, промокоды, интеграции |
| Клиент (новый)                     | например `+7 900 000-00-02` | публичная бронь, личный кабинет                                    |
| Второй пользователь (для изоляции) | например `+7 900 000-00-03` | свой бизнес, проверка чужого доступа                               |
| Тестовый OTP                       | `0000`                      | единый код для всех пользователей                                  |
| Промокод seed                      | `DEMO10`                    | −10 %, лимит 100                                                   |

Ограничения, о которых нужно помнить при повторных прогонах: OTP-код живёт 5 минут, повторный запрос
на тот же телефон — не чаще раза в 60 секунд; IP-лимиты OTP — 10 запросов кода и 20 проверок за 15
минут (счётчик in-memory, сбрасывается `docker compose restart api`); входящий API — 60 запросов в
минуту на ключ.

## 0. Чистый запуск

> Шаги 0.1–0.2 удаляют volume `postgres_data`. Выполняйте на стенде, где нет нужных вам данных.

- [ ] **0.1. Подготовить окружение**

  ```bash
  cp .env.example .env
  ```

  Ожидание: `.env` создан; значения по умолчанию подходят для локального запуска (`COOKIE_SECURE=false`,
  `TEST_OTP_CODE=0000`, `OPENAPI_ENABLED=true`).
- [ ] **0.2. Пересобрать и поднять всё с нуля**

  ```bash
  docker compose down -v
  docker compose up --build -d
  docker compose ps
  ```

  Ожидание: пять сервисов `postgres`, `api`, `web`, `docs`, `mock-external` в состоянии `Up`;
  `postgres` и `api` — `healthy`. При старте `api` автоматически применяет миграции и идемпотентный
  seed (`run-migrations` → `run-seed` → `main`), поэтому демо-данные появляются без ручных команд.
- [ ] **0.3. Проверить доступность сервисов**

  ```bash
  curl -sf http://localhost:3000/api/health | jq
  curl -sI http://localhost:3001/ | head -1
  curl -sI http://localhost:3002/docs | head -1
  curl -sf http://localhost:3003/health | jq
  ```

  Ожидание: `{"status":"ok","database":"up",...}`; web/docs/mock отвечают `200` (docs может отдать
  редирект на `/docs/`). Дополнительно:
  - web: `http://localhost:3001` (главная), `/login`, `/ui-kit`, `/book/demo-studio`;
  - docs: `http://localhost:3002/docs` и `http://localhost:3002/docs/getting-started`;
  - OpenAPI: `http://localhost:3000/api/docs` и `http://localhost:3000/api/openapi.json`;
  - mock-external: `http://localhost:3003`.
- [ ] **0.4. Проверить автосоздание демо-данных**

  ```bash
  curl -sf http://localhost:3000/api/public/businesses/demo-studio | jq '{name, slug, timezone, halls: [.halls[].name]}'
  ```

  Ожидание: `name: "Demo Studio"`, `slug: "demo-studio"`, `timezone: "Europe/Moscow"`, залы
  `["Зал А","Зал Б","Зал В"]`.

## 1. Автоматические проверки

- [ ] **1.1. Линт, типы, unit-тесты, сборка**

  ```bash
  pnpm lint
  pnpm typecheck
  pnpm test
  pnpm build
  ```

  Ожидание: все команды завершаются с кодом `0`. В `pnpm test` — 298 тестов (248 API, 36 contracts,
  14 mock-external), включая доменную логику бронирования, пересечений, доступности, стоимости,
  скидок, OTP и идемпотентности. Biome проверяет в том числе запрет вложенных тернарных операторов.
- [ ] **1.2. Правила кода**
  - нет `any` и вложенных `?:` (Biome зелёный);
  - у экспортируемых функций/хуков/методов есть TSDoc с `{@link http://localhost:3002/docs/...}` и
    ссылка ведёт на существующую страницу и якорь;
  - имена переменных доменные (`bookingStartsAt`, `pricingRule`, `promoCode` и т. п.);
  - каждый этап `ROADMAP.md` отражён страницей в `apps/docs/content/docs`.

## 2. База данных, миграции и seed

```bash
docker compose exec -T postgres psql -U booking -d booking -c \
  "select count(*) as public_tables from information_schema.tables where table_schema='public';"
docker compose exec -T postgres psql -U booking -d booking -c \
  "select count(*) as migrations from drizzle.__drizzle_migrations;"
docker compose exec -T postgres psql -U booking -d booking -c \
  "select conname from pg_constraint where conname='bookings_hall_no_overlap';"
docker compose exec -T postgres psql -U booking -d booking -c \
  "select name, price_per_hour, is_fallback from pricing_rules order by price_per_hour desc;"
```

- [ ] **2.1. Схема и миграции:** 15 таблиц в `public`; 5 записей в `drizzle.__drizzle_migrations`
      (миграции `0000`–`0004`); ограничение `bookings_hall_no_overlap` присутствует; расширение
      `btree_gist` установлено.
- [ ] **2.2. Seed идемпотентен:**

  ```bash
  docker compose exec api node dist/database/run-seed.js
  ```

  Ожидание: `Seed finished: {"users":0,"businesses":0,"memberships":0,"halls":0,"scheduleDays":0,"pricingRules":0,"promoCodes":0,"webhookEndpoints":0,"apiKeys":0}`
  (все счётчики `0`, данные не дублируются).
- [ ] **2.3. Демо-сущности:** владелец, бизнес `demo-studio`, 3 зала (1500/1200/900 ₽/час),
      расписание 10:00–22:00 на 7 дней, промокод `DEMO10`, webhook-endpoint
      `http://mock-external:3003/webhooks/booking`, API-ключ `hb_live_demo_integration_key_0001`
      (в БД только SHA-256 хеш).

## 3. Администратор: вход, бизнес, залы, расписание

- [ ] **3.1. Вход владельца Demo Studio.** Откройте `http://localhost:3001/login`.
  - Введите `+7 900 000-00-01` → «Получить код».
  - Введите `0000` → «Войти».
  - Ожидание: редирект на `/admin`, в списке бизнесов «Demo Studio» с ролью «Владелец»; в шапке
    телефон `+7 900 000-00-01` и кнопка «Выйти». Переход в бизнес открывает календарь
    `/admin/<businessId>/calendar`.
- [ ] **3.2. Проверка входа и guard'ов (curl при необходимости).** В DevTools: cookie `session`
      `HttpOnly`, `SameSite=Lax`, `Path=/`; `GET /api/auth/me` возвращает пользователя и членство.
      Без cookie `GET /api/auth/me` → `401 UNAUTHORIZED`. Откройте `/admin` в приватном окне без входа —
      редирект на `/login?redirect=...`.
- [ ] **3.3. Настройки бизнеса** (`/admin/<businessId>/settings`). Владелец видит название, таймзону
      `Europe/Moscow`, slug `demo-studio` и публичную ссылку `http://localhost:3001/book/demo-studio` с
      кнопкой «Скопировать». Изменение названия/таймзоны/slug сохраняется и отражается в шапке
      (проверьте занятый slug — должно быть понятное сообщение об ошибке; после проверки верните
      `demo-studio`).
- [ ] **3.4. Залы и расписание** (`/admin/<businessId>/halls`). В списке три активных зала.
  - Создайте зал через диалог («Название зала», описание, вместимость, «Базовый тариф, ₽/час»).
    Ожидание: зал создан; автоматически появились расписание 10:00–22:00 на все дни и базовое
    правило тарифа.
  - Попробуйте создать зал с тем же именем в другом регистре → `409 HALL_NAME_TAKEN` с русским
    сообщением.
  - Откройте расписание нового зала (`.../schedule`): переключите рабочий день, измените часы,
    попробуйте `22:00`–`10:00` (валидация), сохраните; проверьте, что изменения учитываются в
    календаре/доступности.
  - Деактивируйте зал и активируйте обратно: неактивный зал скрыт с публичной страницы, история
    сохраняется. После проверки зал можно оставить или деактивировать.
- [ ] **3.5. Роли `owner`/`admin`.** Проверьте через API/БД (если нет второго участника, добавьте
      строку в `business_members` для пользователя без членства) — `admin` не может менять настройки
      бизнеса (`PATCH /api/businesses/:id` → `403 FORBIDDEN`), но управляет залами, расписанием,
      тарифами, промокодами и интеграциями. Для проверки можно использовать unit-тесты
      `business-owner.guard.spec.ts` и ручной curl.

## 4. Тарифы и расчёт стоимости

- [ ] **4.1. Редактор тарифов** (`/admin/<businessId>/halls/<hallId>/pricing` для «Зал А»).
      Видны правила; базовое правило «Базовый тариф» (все дни, 00:00–24:00, 1500 ₽/час) можно
      редактировать, но кнопка удаления заблокирована.
  - Добавьте правило: воскресенье, 10:00–12:00, порог 0 мин, ставка 2000 ₽/час.
  - Попробуйте добавить пересекающееся правило с той же специфичностью → `409 PRICING_RULE_CONFLICT`.
  - Попробуйте удалить базовое правило → `409 PRICING_RULE_CONFLICT`.
- [ ] **4.2. Калькулятор-превью.** На той же странице выберите зал/дату/интервал:
  - «Зал А», будний день 10:00–11:00 → база 1500 ₽ (150000 копеек), один сегмент;
  - интервал, пересекающий два тарифных окна (например, воскресенье 11:00–13:00) → разбивка по
    сегментам: часть по 2000 ₽/час, часть по 1500 ₽/час, сумма считается по half-up;
  - проверьте поле промокода `DEMO10`: «Скидка −10 %», «Итого»; неверный код даёт `422
    PROMO_CODE_NOT_FOUND` с понятным сообщением;
  - длительность 15 минут → `422 BOOKING_DURATION_OUT_OF_RANGE`; интервал вне 10:00–22:00 →
    `422 BOOKING_OUTSIDE_WORKING_HOURS`.
- [ ] **4.3. Публичная котировка** (без cookie):

  ```bash
  curl -s -X POST http://localhost:3000/api/public/businesses/demo-studio/pricing/quote \
    -H 'Content-Type: application/json' \
    -d '{"hallId":"<HALL_ID>","startsAt":"2026-12-29T07:00:00.000Z","endsAt":"2026-12-29T08:00:00.000Z"}'
  ```

  Ожидание: `200`, `baseAmount: 150000`, `totalAmount: 150000`, `segments` с одним сегментом
  (если вы не меняли тарифы «Зал А»).

## 5. Календарь администратора и бронирования

Откройте `/admin/<businessId>/calendar`.

- [ ] **5.1. Отображение.** Переключатель «День/Неделя», навигация по датам, ось с шагом 30 минут,
      колонки активных залов, свободные слоты, занятые блоки, индикатор текущего времени, таймзона
      бизнеса. В сетке отображаются только подтверждённые брони.
- [ ] **5.2. Создание брони.** Кликните по свободному слоту «Зал А» на будущую дату (например,
      вторник 29.12.2026, 10:00). В диалоге «Новая бронь» предзаполнены зал, дата, время начала;
      выберите длительность 1 час, укажите имя «Проверка Админ» и телефон `+7 900 000-00-02`; в блоке
      стоимости — цена из quote. Нажмите «Создать бронь».
      Ожидание: тост «Бронь создана», блок появился в сетке, сумма/скидка совпадают с quote.
- [ ] **5.3. Пересечение.** Попробуйте создать вторую бронь на тот же зал и интервал (кнопка/клик по
      занятому слоту либо тот же слот через API):

  ```bash
  curl -s -o /tmp/overlap.json -w '%{http_code}\n' -b /tmp/owner.cookies \
    -X POST http://localhost:3000/api/businesses/<BUSINESS_ID>/bookings \
    -H 'Content-Type: application/json' \
    -d '{"hallId":"<HALL_ID>","startsAt":"2026-12-29T07:00:00.000Z","endsAt":"2026-12-29T08:00:00.000Z","clientName":"Дубль","clientPhone":"+79000000002"}'
  cat /tmp/overlap.json
  ```

  Ожидание: `409 BOOKING_SLOT_TAKEN` в едином конверте ошибки с `requestId`; в UI — понятное
  сообщение и обновлённая сетка.
- [ ] **5.4. Карточка брони.** Клик по блоку открывает карточку/поповер: клиент, зал, интервал,
      длительность, стоимость, статус, источник; действия «Перенести» и «Отменить».
- [ ] **5.5. Перенос.** Перенесите бронь на соседний свободный час. Ожидание: тост «Бронь
      перенесена», стоимость пересчитана, старый слот освободился, `version` увеличен; при попытке
      перенести на занятый слот — `409 BOOKING_SLOT_TAKEN`.
- [ ] **5.6. Отмена.** Отмените бронь с подтверждением. Ожидание: статус `cancelled`, бронь исчезла
      из сетки (слот снова свободен и доступен для клика/доступности); в API `GET /bookings` бронь
      остаётся со статусом `cancelled`. Повторная отмена/перенос отменённой брони → `409
  INVALID_STATUS_TRANSITION`.
- [ ] **5.7. Доступность.** Через API проверьте `GET /api/businesses/<BUSINESS_ID>/availability?...` —
      свободные интервалы соответствуют сетке (вычитаются только `confirmed`-брони).

### Быстрый API-сценарий брони (альтернатива UI)

```bash
API=http://localhost:3000/api
# вход владельца (если ещё нет cookie)
curl -s -c /tmp/owner.cookies -X POST $API/auth/otp/request \
  -H 'Content-Type: application/json' -d '{"phone":"+79000000001"}'
curl -s -c /tmp/owner.cookies -b /tmp/owner.cookies -X POST $API/auth/otp/verify \
  -H 'Content-Type: application/json' -d '{"phone":"+79000000001","code":"0000"}'
BIZ=$(curl -s -b /tmp/owner.cookies $API/businesses/mine | jq -r '.[0].businessId')
HALL=$(curl -s $API/public/businesses/demo-studio | jq -r '.halls[] | select(.name=="Зал А") | .id')
BOOKING=$(curl -s -b /tmp/owner.cookies -X POST $API/businesses/$BIZ/bookings \
  -H 'Content-Type: application/json' \
  -d "{\"hallId\":\"$HALL\",\"startsAt\":\"2026-12-29T07:00:00.000Z\",\"endsAt\":\"2026-12-29T08:00:00.000Z\",\"clientName\":\"Проверка API\",\"clientPhone\":\"+79000000002\"}")
echo "$BOOKING" | jq '{id,status,source,baseAmount,totalAmount,version}'
BOOKING_ID=$(echo "$BOOKING" | jq -r '.id')
# перенос 11:00–12:00 МСК (08:00–09:00Z)
curl -s -b /tmp/owner.cookies -X PATCH $API/businesses/$BIZ/bookings/$BOOKING_ID \
  -H 'Content-Type: application/json' \
  -d '{"startsAt":"2026-12-29T08:00:00.000Z","endsAt":"2026-12-29T09:00:00.000Z"}' | jq '{status,startsAt,endsAt,baseAmount,version}'
# отмена
curl -s -b /tmp/owner.cookies -X POST $API/businesses/$BIZ/bookings/$BOOKING_ID/cancel \
  -H 'Content-Type: application/json' -d '{"reason":"Проверка флоу"}' | jq '{status,cancelledAt,version}'
```
Ожидание: создание `201` (`confirmed`, `source: "admin"`), перенос `200` (`version: 2`), отмена `200`
(`cancelled`, `version: 3`).

## 6. Промокоды и скидки

- [ ] **6.1. Страница промокодов** (`/admin/<businessId>/promo-codes`). Виден `DEMO10` (−10 %, лимит
      `0/100`, активен). Создайте промокод `CHECK10`: `percent`, 10, лимит использований `1`, остальные
      поля пустые. Проверьте дубликат `CHECK10` → `409 PROMO_CODE_TAKEN`. Проверьте деактивацию и
      повторную активацию (`PATCH`/`DELETE` не удаляют строку и историю).
- [ ] **6.2. Применение в котировке/брони.** Создайте в календаре бронь с `CHECK10` на будний час
      «Зал А»: база 1500 ₽, скидка 150 ₽, итого 1350 ₽; в карточке/списке видна скидка.
  - Попробуйте применить `CHECK10` ко второй брони → `422 PROMO_CODE_LIMIT_REACHED`.
  - Отмените первую бронь → лимит вернулся (`usedCount` снова `0`, в UI `0/1`), теперь `CHECK10`
    снова применяется.
- [ ] **6.3. Перенос с промокодом.** На брони с `CHECK10` нажмите «Перенести»: поле промокода
      закреплено (только чтение), превью пересчитывает цену и скидку на новый интервал (для percent —
      от новой базы half-up; для fixed — `min(value, база)`), итог обновляется.
- [ ] **6.4. Деактивация/срок/минимальная сумма.** Через UI или API проверьте:
  - неактивный код → `422 PROMO_CODE_INACTIVE` (в quote и при создании брони);
  - `validTo` в прошлом → `422 PROMO_CODE_EXPIRED`;
  - `minBookingAmount` больше базы → `422 PROMO_CODE_MIN_AMOUNT`;
  - неизвестный код → `422 PROMO_CODE_NOT_FOUND`.

## 7. Клиентская часть

- [ ] **7.1. Публичная страница.** В приватном окне откройте
      `http://localhost:3001/book/demo-studio`. Ожидание: название бизнеса, таймзона, активные залы с
      вместимостью, описанием, часами и ставкой «от X ₽/час»; выбор даты (чипы на 14 дней и поле даты);
      свободные слоты с шагом 30 минут; выбор длительности; автоматический расчёт стоимости с разбивкой
      по сегментам; поле «Промокод».
  - Неизвестный slug `/book/missing-slug` → экран «Страница бронирования не найдена» (`404`), без
    падения SPA.
  - Выберите занятый слот (если совпадает с бронью) — в кнопках времени его не должно быть.
- [ ] **7.2. Бронирование с инлайн OTP.** Выберите «Зал А», дату `29.12.2026`, свободное время
      (например, 13:00), длительность 1 час, при необходимости введите промокод `DEMO10` («Применить» →
      видно «Скидка по промокоду −10 %» и «Итого»). Нажмите «Оформить бронь».
  - Шаг «Оформление брони»: имя «Проверка Клиент», телефон `+7 900 000-00-02` → «Получить код».
  - Шаг «Подтвердите телефон»: код `0000` → «Подтвердить код».
  - Шаг подтверждения: итоговая цена, интервал, длительность, строки «База/Скидка/Итого» → «Подтвердить
    бронь».
  - Ожидание: сообщение об успехе/экран успеха с деталями и кнопками «Перейти в личный кабинет»,
    «Забронировать ещё»; бронь с `source: public` видна в админском календаре; повторная попытка на
    тот же слот из второго окна → `409 BOOKING_SLOT_TAKEN` с обновлением доступности.
- [ ] **7.3. Личный кабинет.** Перейдите в `/account/bookings` (или войдите телефоном
      `+7 900 000-00-02` / `0000`). Ожидание: бронь в фильтре «Предстоящие» с бизнесом, залом, датой и
      временем в таймзоне бизнеса, длительностью, стоимостью и скидкой; фильтры «Прошедшие» и
      «Отменённые» работают (пустые состояния с понятным текстом).
- [ ] **7.4. Отмена клиентом.** Нажмите «Отменить» у предстоящей брони → подтвердите. Ожидание:
      тост «Бронь отменена», бронь перешла в «Отменённые»; слот снова свободен на публичной странице и
      в админском календаре. Попытка отменить уже отменённую бронь/через API → `409
  INVALID_STATUS_TRANSITION`.
- [ ] **7.5. Брони в разных компаниях.** Создайте второй бизнес (владелец: `/admin` → «Добавить
      бизнес» → пройти онбординг, либо `POST /api/businesses` с уникальным slug), создайте в нём зал;
      клиент бронирует слот на `/book/<новый-slug>` тем же телефоном `+7 900 000-00-02`. В
      `/account/bookings` у клиента должны быть брони обоих бизнесов (разные названия компаний/залов).
- [ ] **7.6. Админская бронь в кабинете клиента.** Создайте в админке бронь с телефоном
      `+7 900 000-00-02`: она появляется в `/account/bookings` этого клиента (привязка по телефону) и
      может быть отменена клиентом до начала. Для незарегистрированного телефона `clientUserId = null`.

## 8. Интеграции и mock-external

Настройка демо-интеграции: в админке `/admin/<businessId>/integrations` уже есть endpoint
`http://mock-external:3003/webhooks/booking` и API-ключ. В `http://localhost:3003` в форме
«Настройки подключения» проверьте:
URL API `http://api:3000` (в Compose), `X-Api-Key` `hb_live_demo_integration_key_0001`, секрет
проверки подписи `whsec_demo_integration_secret_0001`, **ID бизнеса** — UUID из адреса админки
`/admin/<businessId>/...` (если поля пустые — заполните и сохраните). Нажмите «Сохранить настройки».

- [ ] **8.1. Исходящие webhooks.** Создайте новую бронь в админке (свободный слот). В течение
      ~2 секунд:
  - в mock-external в «Принятые webhooks» появилась строка события `booking.created` со статусом
    «подпись верна» / «принято»;
  - в «Полученных бронях» — карточка брони;
  - в админке «Журнал доставок» — доставка `delivered`, HTTP `200`, попытка `1`; кнопка «Payload»
    показывает конверт `{ id, type, occurredAt, businessId, data: { booking } }`.
    Перенесите бронь (`booking.updated`) и отмените (`booking.cancelled`) — появятся новые доставки и
    обновления карточки в mock-external.
- [ ] **8.2. Входящая смена статуса.** В карточке брони в mock-external нажмите «Завершить
      (completed)». Ожидание: запрос `PATCH /api/integrations/v1/bookings/:id/status` с `X-Api-Key` и
      `Idempotency-Key` вернул `200`, `changed: true`; в журнале действий mock-external — HTTP `200`;
      в админке статус брони `completed`; воркер доставил `booking.updated` обратно в mock-external.
- [ ] **8.3. Идемпотентность и повтор события.**
  - «Повторить с тем же ключом» → `200`, заголовок `Idempotency-Replayed: true`, тот же ответ,
    новых событий/изменений нет.
  - «Отправить с новым ключом» для уже достигнутого статуса → `200`, `changed: false`.
  - Попытка недопустимого перехода (`completed → no_show`) → `409 INVALID_STATUS_TRANSITION`.
  - Тот же `Idempotency-Key` с другим телом (curl) → `409 IDEMPOTENCY_KEY_REUSED`.
- [ ] **8.4. Внешняя отмена.** На другой активной брони в mock-external нажмите «Отменить из
      внешней системы» (можно с причиной). Ожидание: `200`, `cancelled`, слот освободился, промокод
      возвращён (если был), событие `booking.cancelled` доставлено.
- [ ] **8.5. Ошибки ключа и подписи.**

  ```bash
  curl -s -o /tmp/invalid-key.json -w '%{http_code}\n' \
    -X PATCH http://localhost:3000/api/integrations/v1/bookings/<BOOKING_ID>/status \
    -H 'Content-Type: application/json' -H 'X-Api-Key: bad-key' \
    -H 'Idempotency-Key: check-bad-key' -d '{"status":"completed"}'
  cat /tmp/invalid-key.json   # 401 INVALID_API_KEY

  curl -s -X POST http://localhost:3003/webhooks/booking \
    -H 'Content-Type: application/json' -H 'X-Webhook-Id: verify-bad-signature' \
    -H 'X-Webhook-Timestamp: 1' -H 'X-Webhook-Signature: sha256=deadbeef' \
    -d '{"id":"00000000-0000-4000-8000-000000000000","type":"booking.created","occurredAt":"2026-12-29T07:00:00.000Z","businessId":"00000000-0000-4000-8000-000000000000","data":{"booking":{}}}' | jq
  ```

  Ожидание: `401 INVALID_API_KEY`; mock-external вернул `status: "invalid_signature"` и записал
  доставку в журнал как `invalid`, не меняя карточки броней. После создания/отзыва нового ключа в
  админке проверьте, что старый секрет/ключ перестаёт работать (секрет показывается один раз).
- [ ] **8.6. Ручная переотправка failed-доставки.** Если в журнале есть `failed`-доставка (например,
      после недоступности mock-external, см. 10.6), кнопка «Повторить» в UI/API
      `POST /api/businesses/:businessId/webhook-deliveries/:deliveryId/retry` переводит её в `pending`,
      сбрасывает `attempts = 0`, и воркер доставляет её. Для `pending`/`delivered` → `409 CONFLICT`.

## 9. Безопасность и негативные проверки

- [ ] **9.1. Заголовки и request-id.**

  ```bash
  curl -sI http://localhost:3000/api/health | grep -iE 'content-security-policy|x-request-id|x-frame-options|x-content-type-options|x-powered-by'
  ```

  Ожидание: CSP (без `upgrade-insecure-requests`), `X-Request-Id`, `X-Frame-Options`, `X-Content-Type-Options: nosniff`;
  `X-Powered-By` отсутствует. Ошибки содержат `requestId`, совпадающий с `X-Request-Id`.
- [ ] **9.2. Проверка Origin на мутациях.**

  ```bash
  curl -s -o /tmp/origin.json -w '%{http_code}\n' -X POST http://localhost:3000/api/auth/otp/request \
    -H 'Content-Type: application/json' -H 'Origin: https://evil.example' \
    -d '{"phone":"+79000000001"}'
  cat /tmp/origin.json   # 403 FORBIDDEN
  ```
- [ ] **9.3. Битый JSON и лимит тела.**

  ```bash
  curl -s -o /tmp/bad-json.json -w '%{http_code}\n' -X POST http://localhost:3000/api/auth/otp/request \
    -H 'Content-Type: application/json' -d '{'
  python3 -c "import json; open('/tmp/big.json','w').write(json.dumps({'phone':'+79000000001','x':'a'*110000}))"
  curl -s -o /tmp/big.json.out -w '%{http_code}\n' -X POST http://localhost:3000/api/auth/otp/request \
    -H 'Content-Type: application/json' --data-binary @/tmp/big.json
  ```

  Ожидание: `400 VALIDATION_FAILED` с безопасным сообщением «Malformed request body»; `413
  PAYLOAD_TOO_LARGE` без деталей парсера.
- [ ] **9.4. Rate limiting OTP и входящего API.** Перезапустите API, чтобы сбросить in-memory
      счётчики (`docker compose restart api`), затем:

  ```bash
  for i in $(seq 1 11); do
    curl -s -o /dev/null -w "$i:%{http_code}\n" -X POST http://localhost:3000/api/auth/otp/request \
      -H 'Content-Type: application/json' -d '{"phone":"+79000000999"}'
  done
  ```

  Ожидание: первые ответы `200`/`429 OTP_RESEND_COOLDOWN` (cooldown по телефону), после исчерпания
  лимита — `429 TOO_MANY_REQUESTS` с `details.retryAfterSeconds` и заголовком `Retry-After`. Для
  входящего API — 61-й запрос за минуту с одним ключом → `429 TOO_MANY_REQUESTS`.
- [ ] **9.5. Тенантная изоляция.** Войдите новым телефоном `+7 900 000-00-03` (создайте свой бизнес
      или войдите на `/login`), затем с его cookie:
  - `GET /api/businesses/<BUSINESS_ID_DEMO>` → `404 BUSINESS_NOT_FOUND`;
  - `GET /api/businesses/<BUSINESS_ID_DEMO>/halls` → `404 BUSINESS_NOT_FOUND`;
  - `PATCH /api/businesses/<BUSINESS_ID_DEMO>/bookings/<id>` → `404`;
  - чужая бронь в `/api/me/bookings/<id>` → `404 BOOKING_NOT_FOUND`;
  - клиент без членства на админском маршруте → `404 BUSINESS_NOT_FOUND` (не раскрывает
    существование бизнеса).
- [ ] **9.6. Отзыв API-ключа.** В `/admin/<businessId>/integrations` → «Ключи доступа» отзовите
      временный ключ (не демо-ключ, либо создайте тестовый) и проверьте `401 INVALID_API_KEY` при
      запросе с ним. Аналогично: деактивированный webhook endpoint не получает новых событий, его
      журнал сохраняется.

## 10. Надёжность, гонки и восстановление

- [ ] **10.1. Данные переживают рестарт.** Создайте/запомните бронь, затем:

  ```bash
  docker compose down && docker compose up -d
  ```

  После `healthy` проверьте: список броней/настройки на месте, cookie-сессия продолжает работать,
  health `200`. Автоматический seed при старте идемпотентен (не дублирует Demo Studio/залы).
- [ ] **10.2. Недоступность PostgreSQL.**

  ```bash
  docker compose stop postgres
  time curl -s -o /tmp/health.json -w '%{http_code}\n' http://localhost:3000/api/health
  cat /tmp/health.json
  docker compose start postgres
  ```

  Ожидание: health возвращает `503 { "status":"error","database":"down" }` примерно за время
  таймаута пула (~5 с), API не падает; после запуска Postgres health снова `200` без перезапуска API.
- [ ] **10.3. Недоступность mock-external.** Остановите `mock-external`, создайте бронь: бронь
      создаётся (`201`), health API `200`, доставка остаётся `pending`/получает следующую попытку;
      запустите mock-external обратно — воркер доставит событие повторной попыткой (`delivered`,
      `attempts` увеличился). Ошибки доставки не роняют API.
- [ ] **10.4. Гонка двух броней на один слот.** На свободный слот выполните два параллельных
      запроса (например, два процесса `curl ... & ... & wait`) с одним залом/интервалом от разных
      клиентов/из одной сессии. Ожидание: ровно один `201`, второй `409 BOOKING_SLOT_TAKEN`; в БД нет
      пересекающихся `confirmed`-броней (exclusion constraint `bookings_hall_no_overlap`).
- [ ] **10.5. Гонка отмены и переноса.** Запустите параллельно `PATCH` переноса и `cancel` одной
      подтверждённой брони. Ожидание: один запрос успешен, второй получает `409
  INVALID_STATUS_TRANSITION`; итоговый статус не противоречит событиям/outbox (нет «воскресшей»
      брони).
- [ ] **10.6. Повтор входящего события.** Два параллельных запроса с одним `Idempotency-Key` и тем
      же телом: оба могут вернуть `200`, тело первого сохранено, `booking.version` увеличивается один
      раз, второй ответ содержит `Idempotency-Replayed: true`. Проверьте `booking_events`/`webhook_deliveries`
      — нет дублей.

## 11. UX, доступность и браузерная проверка

- [ ] **11.1. Маршруты SPA.** Проверьте на 1440px и 375px без горизонтального скролла страницы и
      без JS-ошибок в консоли:
      `/`, `/login`, `/ui-kit`, `/onboarding`, `/admin`, `/admin/<id>/calendar`, `/admin/<id>/halls`,
      `/admin/<id>/halls/<hallId>/schedule`, `/admin/<id>/halls/<hallId>/pricing`, `/admin/<id>/promo-codes`,
      `/admin/<id>/integrations`, `/admin/<id>/settings`, `/book/demo-studio`, `/account/bookings`,
      `/api/docs` (Swagger UI), `/docs` (Fumadocs).
- [ ] **11.2. Состояния.** Есть скелетоны загрузки (`aria-busy`/`role="status"`), пустые состояния с
      действием, `errorComponent` с кнопкой «Повторить» и `notFoundComponent` на неизвестном пути
      (например, `/unknown`). Ошибки API показываются по-русски рядом с полем/в диалоге, успешные
      действия — тостом.
- [ ] **11.3. Клавиатура и фокус.** Dialog закрывается по Esc и клику вне, фокус возвращается на
      триггер; Select/Popover/Tabs/Combobox/OTP Input управляются с клавиатуры (стрелки/Enter/Esc/
      Tab); `:focus-visible` видим; иконочные кнопки имеют `aria-label`; при `prefers-reduced-motion`
      анимации отключаются/сокращаются.
- [ ] **11.4. Визуальная система.** Используются токены из `design-system/hall-booking/MASTER.md`
      (primary `#2563EB`, accent `#EA580C`, фон `#F8FAFC`, Plus Jakarta Sans); контраст текста ≥ 4.5:1,
      границ контролов ≥ 3:1; все интерактивные элементы собраны из `components/ui` (UI SDK + Tailwind),
      без нативных диалогов/меню; UI на русском.

## 12. Документация и поставка

- [ ] **12.1. Fumadocs.** Доступны разделы: обзор, быстрый старт, правила разработки, справочник
      API, архитектура (overview, domain-model, multi-tenancy, security, reliability), функции (все
      страницы), интеграции (3 страницы), тестирование, диагностика, ADR-001…004, ai-usage, ADR
      раздела 5 (tech-decisions, bukza-migration, commercial-estimate — после их добавления). Навигация
      в `meta.json` содержит все страницы; поиск работает; якоря TSDoc-ссылок существуют.
- [ ] **12.2. README и журналы.** В корне есть `README.md` (быстрый старт, порты, демо-данные,
      структура, реализовано/не реализовано), `AI_USAGE.md`, `TIME_LOG.md`, `VERIFICATION.md`;
      ссылки на разделы 5–6 (`DESC.md`) ведут в README/документацию.
- [ ] **12.3. Swagger/OpenAPI.** `http://localhost:3000/api/docs` открывается, `/api/openapi.json`
      содержит пути и схемы; в production-режиме вне локального compose OpenAPI отключается по умолчанию.
- [ ] **12.4. Чистота репозитория.** `pnpm lint && pnpm typecheck && pnpm test && pnpm build`
      зелёные; в `ROADMAP.md` отмечены этапы и шаги; в `REVS.md` зафиксированы правки сессии.

## Итоговая таблица результата

Заполните по итогам прогона (дата, окружение, кто проверял):

| Раздел                                     | Статус | Замечания |
| ------------------------------------------ | ------ | --------- |
| 0. Чистый запуск                           |        |           |
| 1. Автоматические проверки                 |        |           |
| 2. БД, миграции и seed                     |        |           |
| 3. Администратор: бизнес, залы, расписание |        |           |
| 4. Тарифы и расчёт стоимости               |        |           |
| 5. Календарь и бронирования                |        |           |
| 6. Промокоды                               |        |           |
| 7. Клиентская часть                        |        |           |
| 8. Интеграции и mock-external              |        |           |
| 9. Безопасность и негативные проверки      |        |           |
| 10. Надёжность, гонки, восстановление      |        |           |
| 11. UX и доступность                       |        |           |
| 12. Документация и поставка                |        |           |

**Критерий приёмки:** все обязательные шаги разделов 0–9 отмечены и дали ожидаемый результат;
разделы 10–12 подтверждают устойчивость, UX и полноту поставки; найденные дефекты зафиксированы с
шагами воспроизведения и severity.
