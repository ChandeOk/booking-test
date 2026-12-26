# ROADMAP — онлайн-бронирование и управление арендой помещений

Подробный план реализации прототипа по `DESC.md`: SaaS-платформа для сервисного бизнеса, первый модуль — управление арендой помещений (залов) с онлайн-бронированием.

Документ является основным трекером работ: этапы и шаги отмечаются флажком `[x]` по мере выполнения. Чекбокс «Этап N завершён» отмечается только тогда, когда выполнены все шаги этапа и Definition of Done (см. ниже).

---

## Принятые решения по итогам обсуждения (26.12.2026)

- **Объём:** обязательные требования `DESC.md` 3.1–3.5 + выбранная опция 3.6 «Промокоды и скидки» + разделы 5–6 (обоснование решений и формат результата). Остальные опции 3.6 — в backlog.
- **Интеграции (3.5):** отдельное приложение-имитация внешней системы `apps/mock-external` в репозитории и в Docker Compose.
- **Авторизация:** единый OTP-flow с тестовым кодом `0000` (запрос кода → проверка → сессия) для администратора и клиента.
- **Тесты:** только unit-тесты доменной логики (Vitest): бронирование, пересечения, доступность, расчёт стоимости, скидки, OTP, идемпотентность. Интеграционные/E2E-тесты и CI — в backlog; гарантии БД и сквозные сценарии проверяются ручным smoke-чек-листом.
- **Запуск:** локально через Docker Compose (Postgres, API, web, docs, mock-external) одной командой; публичный деплой не требуется.
- **Язык:** UI, ROADMAP и Fumadocs — русский; код, имена, комментарии и TSDoc — английский.
- **Фронтенд:** SPA на Vite + React (latest) + TanStack Router + TanStack Query; документация — отдельное приложение Fumadocs на Next.js (`/docs`).
- **UI:** стилизация — Tailwind CSS (дизайн-токены, утилитарные классы); интерактивные компоненты (диалоги, поповеры, меню, вкладки, тосты и т.п.) строятся на headless-поведениях UI SDK (`vercel-labs/ui`: `@ui-sdk/core` + `@ui-sdk/react`) и собираются в `apps/web/src/components/ui`. В работу агента добавляется скилл `ui-sdk`.
- **Дизайн-система:** стиль, палитра, типографика, UX-правила и пре-деливери чек-листы подбираются со скиллом `ui-ux-pro-max` (UI UX Pro Max, https://www.uupm.cc/); итог сохраняется в `design-system/hall-booking/MASTER.md` и переносится в Tailwind `@theme`.
- **Этап 4 (уточнено в сессии):** в визарде `/onboarding` бизнес создаётся на первом шаге (`POST /api/businesses` сразу после проверки slug), а зал с базовым тарифом и расписание — на финальном шаге; настройки бизнеса (название, slug, таймзона) меняет только `owner` (`admin` → `403 FORBIDDEN`), залы и расписание доступны обоим участникам; имя зала уникально внутри бизнеса без учёта регистра; пользователь может создавать несколько бизнесов.
- **Этап 5 (уточнено в сессии):** базовое правило зала можно редактировать целиком, но нельзя удалить (`is_fallback` + частичный unique-индекс, `DELETE` → `409 PRICING_RULE_CONFLICT`); `baseAmount = roundHalfUp(точная сумма «копейка × минута» / 60)`, сегменты округляются half-up, копеечный остаток распределяется с конца без отрицательных сумм (`Σ segments[].amount === baseAmount`); правила тарифов меняют `owner` и `admin`; публичная котировка без авторизации работает только для активного зала бизнеса по slug; ставка `0 ₽/час` разрешена; quote сразу проверяет длительность 30–1440 минут, рабочие часы зала и кратность интервала минуте.
- **Этап 6 (уточнено в сессии):** админский API броней — только создание, перенос и отмена (статусы `completed`/`no_show` реализованы доменной моделью и unit-тестами, но не выставляются через API/UI); в сетке календаря отображаются только `confirmed`-брони; `promoCode` в запросах игнорируется до этапа 8 (`discountAmount = 0`, `promoCodeId = null`); ось времени динамическая — от минимального открытия до максимального закрытия отображаемых залов/дней с округлением до 30 минут (fallback 10:00–22:00); после проверки библиотек (UI SDK `Calendar`/`Timeline`, Schedule-X и FullCalendar с колонками залов — платные premium-модули, react-big-calendar без мультизалов) выбрана собственная сетка: день — колонки активных залов, неделя — 7 дней × подколонки залов на общей оси 30 минут с горизонтальным скроллом.
- **Этап 7 (уточнено в сессии):** админские брони связываются с зарегистрированным пользователем по нормализованному `clientPhone` (`client_user_id` заполняется, если пользователь найден) и появляются в его личном кабинете; фильтры `/api/me/bookings`: `upcoming` = `confirmed` и `endsAt > now` (asc), `past` = `endsAt <= now` и не `cancelled` (desc), `cancelled` = `status = cancelled` (desc), по умолчанию `upcoming`; клиентская отмена: чужая/невалидная бронь → `404 BOOKING_NOT_FOUND`, не `confirmed` или уже началась → `409 INVALID_STATUS_TRANSITION`; публичный `GET /api/public/businesses/:slug` отдаёт `{ name, slug, timezone, halls: [{ id, name, description, capacity, baseHourlyRate, schedule }] }` только активных залов (базовая ставка включена); на `/book/$slug` выбор зала/даты/слота/длительности и цена — на странице, а оформление — в диалоге с шагами «имя и телефон → инлайн OTP → подтверждение с итоговой ценой», после успеха на странице показывается экран успеха.
- **Этап 8 (уточнено в сессии):** `DELETE /api/businesses/:businessId/promo-codes/:promoCodeId` — мягкая деактивация (`is_active = false`; строка, `promo_redemptions` и привязанные брони сохраняются, вернуть код можно через `PATCH { isActive: true }`); управляют промокодами и `owner`, и `admin`; quote (админский и публичный) с неприменимым кодом отвечает `422` конкретным кодом `PROMO_CODE_*`; дубликат кода в бизнесе — новый код `PROMO_CODE_TAKEN` (`409 Conflict`); при переносе брони скидка пересчитывается тем же промокодом (`percent` — от новой базы half-up, `fixed` — `min(value, base)`) без перепроверки срока, лимита, активности и минимальной суммы, а `promo_redemptions.discount_amount` обновляется; в диалоге переноса код закреплён (поле только для чтения), для превью добавлен `POST /api/businesses/:businessId/bookings/:bookingId/quote`, пересчитывающий скидку закреплённого промокода; поле промокода дополнительно добавлено в калькулятор стоимости зала; все `PROMO_CODE_*`, кроме `PROMO_CODE_TAKEN`, отображены на `422` (включая неизвестный `promoCodeId` в админском CRUD).
- **Этап 9 (уточнено в сессии):** `DELETE /api/businesses/:businessId/webhook-endpoints/:endpointId` — мягкая деактивация (`is_active = false`, идемпотентно; endpoint и журнал доставок сохраняются; pending-доставки деактивированного endpoint'а помечаются `failed` воркером); управляют webhook-endpoints, журналом доставок и API-ключами и `owner`, и `admin`; внешняя смена статуса `confirmed → completed/no_show` публикует `booking.updated` (внешняя отмена — `booking.cancelled`); ручная переотправка `failed`-доставки сбрасывает `attempts = 0` и даёт новый цикл до 6 попыток (`next_attempt_at = now()`), для `pending`/`delivered` → `409 CONFLICT`; seed Demo Studio создаёт демо webhook-endpoint `http://mock-external:3003/webhooks/booking` (все 3 события, фиксированный секрет `whsec_demo_integration_secret_0001`) и демо API-ключ `hb_live_demo_integration_key_0001`; mock-external хранит состояние в памяти, невалидную подпись пишет в журнал со статусом `invalid` и не обрабатывает; подпись — `sha256=hex(HMAC_SHA256(secret, timestamp + "." + rawBody))` с Unix-таймстампом в секундах; `Idempotency-Key` хешируется с методом, путём (с `bookingId`) и канонизированным телом; ошибочные ответы (`INVALID_STATUS_TRANSITION`, `IDEMPOTENCY_KEY_REUSED`) не сохраняются в `idempotency_keys`.
- **Этап 11 (уточнено в сессии):** добавлен корневой `VERIFICATION.md` (пошаговый флоу проверки
  приложения); этап начат без ADR — созданы `README.md` и страница Fumadocs `ai-usage`, проведена
  вычитка существующих страниц, `api` в Docker Compose автоматически выполняет идемпотентный seed
  после миграций; ADR-страницы разделов 5–6 (`tech-decisions`, `bukza-migration`,
  `commercial-estimate`) собраны после ответов пользователя (REVS №17–18).
- **Этап 10 (реализовано в сессии):** проверка Origin на мутациях (`RequestOriginGuard`: чужой `Origin`/`Referer` или `Sec-Fetch-Site: cross-site` → `403 FORBIDDEN`, серверные клиенты без браузерных заголовков допускаются); rate limiting in-memory на экземпляр (`POST /auth/otp/request` — 10/15 мин на IP, `POST /auth/otp/verify` — 20/15 мин на IP, `/api/integrations/v1/*` — 60/мин на SHA-256 `X-Api-Key` или IP; `429 TOO_MANY_REQUESTS` + `details.retryAfterSeconds` + `Retry-After`); `helmet` с CSP (без `upgrade-insecure-requests` для локального HTTP), CORS только для `WEB_ORIGIN`, лимит тела `API_BODY_LIMIT_BYTES` (100 КиБ) → новый код `PAYLOAD_TOO_LARGE` (413); санитизация сообщений framework-ошибок `400/413/415`; таймаут пула PostgreSQL `DATABASE_CONNECTION_TIMEOUT_MS` (5 с) и обработчик `pool.on('error')`; graceful shutdown воркера дожидается текущего тика; `rescheduleWithEvent` блокирует строку `FOR UPDATE` и требует `status = 'confirmed'`; гонка уникального кода промокода → `409 PROMO_CODE_TAKEN`; UX-ревизия по `ui-ux-pro-max` с переводом видимых подписей на русский, контрастными токенами, скелетонами, пустыми состояниями, `errorComponent` и `defaultPendingComponent`.

---

## Стек и структура репозитория

| Технология                                                 | Где и зачем                                                                                                                                            |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Fumadocs (Next.js)                                         | `apps/docs` — документация продукта, архитектуры, API и интеграций; источник страниц для `@link` в TSDoc                                               |
| TanStack Router                                            | `apps/web` — file-based маршрутизация SPA, типизированные search params, `beforeLoad`-guards                                                           |
| TanStack Query                                             | `apps/web` — серверное состояние, кэш, мутации, инвалидация, фоновое обновление календаря и доступности                                                |
| React (latest)                                             | `apps/web` — пользовательский интерфейс                                                                                                                |
| Tailwind CSS                                               | `apps/web` — стилизация и дизайн-токены (утилитарные классы, `@theme`)                                                                                 |
| UI SDK (`vercel-labs/ui`: `@ui-sdk/core`, `@ui-sdk/react`) | `apps/web` — headless-поведения для доступных компонентов: клавиатурная навигация, фокус, выбор, popup/dismiss, ARIA; скилл `ui-sdk` для агента        |
| UI UX Pro Max (скилл `ui-ux-pro-max`, `ui-ux-pro-max-cli`) | дизайн-интеллект для агента: стили, палитры, шрифтовые пары, UX-гайдлайны и гайдлайны React/Tailwind; поиск через `scripts/search.py` (нужен Python 3) |
| NestJS                                                     | `apps/api` и `apps/mock-external` — модульный backend, DI, guards, фоновый воркер                                                                      |
| TypeScript (strict)                                        | весь код монорепозитория                                                                                                                               |
| Biome                                                      | единые линт и форматирование, включая запрет вложенных тернарных операторов                                                                            |
| Drizzle ORM                                                | `apps/api` — схема БД, миграции, типизированные запросы                                                                                                |
| Zod                                                        | `packages/contracts` — DTO, env-конфиг, webhook-события, единые типы для api и web                                                                     |
| PostgreSQL 17                                              | основная БД: транзакции, `btree_gist` + exclusion constraint, `FOR UPDATE SKIP LOCKED`, JSONB                                                          |
| pnpm + pnpm workspace                                      | монорепозиторий и скрипты (`pnpm@12.31.0`, Node 24)                                                                                                    |
| Docker Compose                                             | локальный запуск `postgres` + `api` + `web` + `docs` + `mock-external`                                                                                 |
| Vitest                                                     | unit-тесты доменной логики в `apps/api`                                                                                                                |

Целевая структура:

```text
test-booking/
├── AGENTS.md                 # правила разработки и workflow для агента и команды
├── ROADMAP.md                # этот файл
├── README.md                 # обзор, запуск, реализовано/не реализовано (этап 11)
├── AI_USAGE.md, TIME_LOG.md  # раздел 6: ИИ-инструменты и фактическое время
├── biome.json, tsconfig.base.json, pnpm-workspace.yaml, docker-compose.yml, .env.example
├── .agents/skills/           # скиллы skills.sh: tanstack-router, tanstack-query, ui-sdk,
│                             #   vercel-react-best-practices, vercel-composition-patterns
├── .opencode/skills/         # скилл ui-ux-pro-max (ui-ux-pro-max-cli)
├── design-system/hall-booking/  # MASTER.md — дизайн-система от ui-ux-pro-max (этап 1)
├── apps/
│   ├── api/                  # NestJS + Drizzle + Zod-validation + Vitest
│   ├── web/                  # Vite SPA: React + TanStack Router + TanStack Query + Tailwind CSS + UI SDK
│   ├── docs/                 # Fumadocs (Next.js), basePath /docs
│   └── mock-external/        # имитация внешней системы (NestJS + веб-страница)
└── packages/
    └── contracts/            # Zod-схемы, типы, enum-ы, коды ошибок, webhook-контракты
```

Локальные адреса:

| Сервис                                                                  | Адрес                                     |
| ----------------------------------------------------------------------- | ----------------------------------------- |
| web (админка, публичное бронирование, личный кабинет)                   | `http://localhost:3001`                   |
| api (префикс `/api`, health `/api/health`, OpenAPI `/api/openapi.json`) | `http://localhost:3000`                   |
| docs (Fumadocs)                                                         | `http://localhost:3002/docs`              |
| mock-external                                                           | `http://localhost:3003`                   |
| postgres                                                                | `localhost:5432` (только для dev-отладки) |

Публичная ссылка бизнеса: `http://localhost:3001/book/<slug>`.

---

## Как ведётся ROADMAP

- Каждый этап начинается строкой `- [ ] **Этап N завершён**` — она отмечается последней.
- Шаги внутри этапа сгруппированы по блокам (Backend / Frontend / Тесты / Документация).
- Если объём этапа меняется, шаг не удаляется молча: рядом добавляется пометка с датой и причиной.
- Путь работы над этапом: свериться с `ROADMAP.md` → код → unit-тесты → страница(ы) Fumadocs + TSDoc с `@link` → ручная проверка сценария → отметить шаги.
- Порядок и зависимости этапов:

```mermaid
flowchart LR
  S1["1. Скиллы, правила и инициализация"] --> S2["2. Архитектура и доменная модель"]
  S2 --> S3["3. Аутентификация OTP"]
  S3 --> S4["4. Бизнес, залы, расписание"]
  S4 --> S5["5. Тарифы и расчёт стоимости"]
  S5 --> S6["6. Бронирование и календарь админа"]
  S6 --> S7["7. Клиентская часть"]
  S7 --> S8["8. Промокоды и скидки"]
  S8 --> S9["9. Интеграции и mock-сервис"]
  S9 --> S10["10. Надёжность, безопасность, UX"]
  S10 --> S11["11. Документация, обоснование и сдача"]
```

### Definition of Done этапа

1. Все шаги этапа отмечены `[x]`, строка «Этап N завершён» отмечена.
2. `pnpm lint`, `pnpm typecheck`, `pnpm build`, `pnpm test` проходят.
3. Для новой/изменённой логики (бронирование, пересечения, доступность, стоимость, скидки, OTP, идемпотентность) написаны unit-тесты.
4. Каждая новая/изменённая функция, метод и хук имеют TSDoc с `{@link}` на существующую страницу Fumadocs.
5. Страница(ы) этапа добавлены в `apps/docs`, доступны из навигации Fumadocs и описывают реализованное поведение.
6. `docker compose up --build` поднимает актуальную версию, ручной сценарий этапа проходит.
7. UI на русском языке; вёрстка на Tailwind-токенах из `design-system/hall-booking/MASTER.md` (скилл `ui-ux-pro-max`), интерактивные элементы — из `components/ui` на поведениях UI SDK (без самописных диалогов/меню/вкладок в обход библиотеки); код и TSDoc на английском, имена переменных доменные.

---

## Матрица соответствия требованиям `DESC.md`

| Требование                                                                              | Этап(ы)                                 |
| --------------------------------------------------------------------------------------- | --------------------------------------- |
| 3.1 Регистрация администратора по телефону, тестовый код `0000`                         | 3, 4                                    |
| 3.1 Создание бизнеса                                                                    | 4                                       |
| 3.1 Создание и редактирование нескольких залов                                          | 4                                       |
| 3.1 Рабочие дни и время доступности каждого зала                                        | 4                                       |
| 3.1 Простой и понятный процесс регистрации и настройки                                  | 4, 10                                   |
| 3.2 Единый календарь бронирований всех залов                                            | 6                                       |
| 3.2 Отображение свободного и занятого времени                                           | 6, 7                                    |
| 3.2 Бронирование на различную продолжительность                                         | 5, 6                                    |
| 3.2 Создание, перенос и отмена бронирования администратором                             | 6                                       |
| 3.2 Предотвращение пересекающихся бронирований одного зала                              | 6 (unit-тесты + ограничение БД), 10     |
| 3.2 Автоматическое освобождение времени после отмены                                    | 6 (unit-тесты), 7                       |
| 3.3 Стоимость от зала, дня недели, времени суток, продолжительности                     | 5                                       |
| 3.3 Автоматический расчёт при пересечении нескольких тарифных интервалов                | 5                                       |
| 3.4 Уникальная публичная ссылка на систему бронирования бизнеса                         | 4, 7                                    |
| 3.4 Просмотр доступных залов, свободного времени и стоимости                            | 7                                       |
| 3.4 Самостоятельное бронирование клиентом                                               | 7                                       |
| 3.4 Авторизация по номеру телефона                                                      | 3, 7                                    |
| 3.4 Личный кабинет: просмотр и отмена своих броней в разных компаниях                   | 7                                       |
| 3.5 Исходящие webhooks: создание, изменение, отмена бронирования                        | 9                                       |
| 3.5 Входящие события: изменение статуса, отмена из внешней системы                      | 9                                       |
| 3.5 Обработка ошибок, повторных событий, защита от дублирования                         | 9, 10                                   |
| 3.5 Имитация внешней системы                                                            | 9                                       |
| 3.6 Промокоды и скидки (выбранная опция; остальные опции — backlog)                     | 8                                       |
| 4 Подключаемость новых модулей, масштабируемость, сопровождаемость                      | 2, 11, все этапы (документация + TSDoc) |
| 4 Мультитенантность и изоляция данных компаний                                          | 2, 4, 7, 10                             |
| 4 Надёжность интеграций, целостность данных, безопасность                               | 3, 5, 6, 8, 9, 10                       |
| 5 Обоснование стека и архитектуры, ограничения, развитие, переход с Bukza, оценка       | 2, 11                                   |
| 6 Исходный код, работающий прототип/инструкция запуска, описание архитектуры, ИИ, время | 1, 11                                   |

---

## Этап 1. Скиллы, правила и инициализация

**Требования `DESC.md`:** 4 (сопровождение и развитие), 6 (исходный код и инструкция запуска), 7 (эффективное использование ИИ и времени); правила из постановки задачи.
**Зависит от:** нет.
**Результат этапа:** монорепозиторий pnpm workspace, поднимающийся `docker compose up --build` (Postgres, API, web, docs, mock-external), подключённые скиллы TanStack Router/Query, React (latest), UI SDK (`vercel-labs/ui`) и UI UX Pro Max (`ui-ux-pro-max`), выбранная дизайн-система (`design-system/hall-booking/MASTER.md` → Tailwind `@theme`), база UI-компонентов, зафиксированные правила и тулинг.

- [x] **Этап 1 завершён** (26.12.2026)

### Скиллы

- [x] Скилл `tanstack-router`: установлен через `pnpm dlx skills@latest add tanstack-skills/tanstack-skills --skill tanstack-router --skill tanstack-query -a opencode -p --copy -y` в `.agents/skills/tanstack-router` (OpenCode обнаруживает `.agents/skills` и `.opencode/skills`); источник и commit зафиксированы в `skills-lock.json`. Дополнительно из того же источника установлен `tanstack-query` (`.agents/skills/tanstack-query`).
- [x] Скилл `react-latest`: закрыт двумя скиллами Vercel из `vercel-labs/agent-skills` (commit в `skills-lock.json`): `.agents/skills/vercel-react-best-practices` (правила React/Next.js, хуки, производительность рендера) и `.agents/skills/vercel-composition-patterns` (композиция компонентов, React 19 API).
- [x] Скилл `ui-sdk` (https://github.com/vercel-labs/ui): установлен командой `pnpm dlx skills@latest add vercel-labs/ui --skill ui-sdk -a opencode -p --copy -y` в `.agents/skills/ui-sdk`; источник и commit — в `skills-lock.json`. Документация компонентов установленной версии читается из `node_modules/@ui-sdk/react/docs/llms.txt`.
- [x] Скилл `ui-ux-pro-max` (https://www.uupm.cc/, https://github.com/nextlevelbuilder/ui-ux-pro-max-skill): установлен через `pnpm dlx ui-ux-pro-max-cli init --ai opencode` в `.opencode/skills/ui-ux-pro-max` (CLI 2.15.0); Python 3.14.4 доступен, `scripts/search.py` и CSV-данные на месте. Дополнительные шаблоны установщика (`slides`, `banner-design`, `brand`, `design`, `design-system`, `ui-styling`) удалены как не относящиеся к прототипу.
- [x] Все шесть скиллов (`tanstack-router`, `tanstack-query`, `vercel-react-best-practices`, `vercel-composition-patterns`, `ui-sdk`, `ui-ux-pro-max`) обнаруживаются агентом в сессии; в `AGENTS.md` зафиксирована обязанность ссылаться на них в web-этапах (UI-задачи и аудит UX — со ссылкой на `ui-sdk` и `ui-ux-pro-max`).

### Правила (зафиксированы в `AGENTS.md` и на странице Fumadocs `contributing`)

- [x] **Без вложенных тернарных операторов.** Вложенные `?:` запрещены; вместо них — `if/else`, `switch`, функции-мапперы. В `biome.json` включено правило `style/noNestedTernary` (`error`); Biome `style/useImportType` отключён, чтобы классы с DI из NestJS оставались value-импортами.
- [x] **Документация Fumadocs.** Каждый этап ROADMAP отражается страницей/разделом в `apps/docs/content/docs` в том же этапе, что и код; без страницы этап не считается завершённым.
- [x] **TSDoc с ссылкой на доку.** Каждая функция, метод и React-хук аннотируются TSDoc (`summary`, `@param`, `@returns`, `@throws`, `@remarks`) и содержат `{@link http://localhost:3002/docs/...}`. Базовый URL, шаблон и карта «модуль → страница документации» зафиксированы в `AGENTS.md` и `contributing`; якоря задаются явно (`## Заголовок [#anchor-id]`).
- [x] **Тесты на логику бронирования и пересечений.** Unit-тесты (Vitest) обязательны для этапов, где появляется или меняется доменная логика: бронирование, пересечения, доступность, расчёт стоимости, скидки, OTP, идемпотентность. На этапе 1 настроен Vitest в `apps/api` и `apps/mock-external`, добавлены первые unit-тесты env-конфигов (5 + 3 теста).
- [x] **Понятные имена переменных.** Только доменные имена (`bookingStartsAt`, `hallWorkingHours`, `pricingRule`, `promoCode`, `webhookDelivery`); запрещены абстрактные `data`, `item`, `obj`, `temp`, `val`, `arr`, `res`; булевы — с `is/has/can`, функции — с глаголом. Глоссарий терминов (booking, hall, business, client, slot, pricing rule, promo code) — в `contributing` и `AGENTS.md`.
- [x] Дополнительные правила: strict TypeScript (без `any`, `noUncheckedIndexedAccess`), валидация внешних входов через Zod-схемы из `packages/contracts`, обязательный tenant-scope по `business_id`, код и TSDoc на английском, UI и документация на русском, Conventional Commits, один коммит на этап.
- [x] Шаблон TSDoc и пример ссылки — в `AGENTS.md` и в `contributing`:

```ts
/**
 * Calculates the base price of a booking interval split by pricing rule segments.
 *
 * @param bookingInterval - Half-open interval [startsAt, endsAt) in UTC.
 * @param pricingRules - Pricing rules configured for the hall.
 * @returns Base amount in minor units (kopecks) with per-segment breakdown.
 * @throws {PricingRuleMissingError} When no rule covers part of the interval.
 * @remarks See {@link http://localhost:3002/docs/features/pricing#algorithm | Pricing algorithm}.
 */
```

### Инициализация монорепозитория

- [x] `git init` (ветка `main`), `.gitignore` (`node_modules`, `dist`, `.next`, `.env`, `coverage`, кэши), `.dockerignore`, `.editorconfig`, `.env.example` (все переменные с описанием и dev-значениями).
- [x] pnpm workspace: `pnpm-workspace.yaml` (`apps/*`, `packages/*`, `allowBuilds: esbuild`, `minimumReleaseAgeExclude` от pnpm), корневой `package.json` (`private: true`, `packageManager: pnpm@12.31.0`, `engines` Node 24, скрипты `dev`, `build`, `lint`, `lint:fix`, `format`, `typecheck`, `test`, `db:generate`, `db:migrate`, `db:seed`). Зависимости зафиксированы `pnpm-lock.yaml`.
- [x] Общая конфигурация: `tsconfig.base.json` (strict, `noUncheckedIndexedAccess`), `biome.json` (formatter + linter, `style/noNestedTernary`, `useImportType: off`, Tailwind-директивы в CSS, parameter decorators для NestJS).
- [x] `apps/api`: NestJS 12.7.6 (Express), глобальный префикс `/api`, `GET /api/health` (200/503, схема в `@booking/contracts`), подключение к PostgreSQL через `pg` Pool и Drizzle 0.45, `drizzle.config.ts`, baseline-миграция `drizzle/0000_baseline.sql` (`btree_gist`), скрипты `db:migrate`/`db:seed` (seed на этапе 1 — заглушка), Zod-валидация env с автоподхватом корневого `.env` при локальном запуске.
- [x] `apps/web`: Vite 8.4.6 + React 19.3.1 + TanStack Router 1.172.1 (file-based routes в `src/routes`, `routeTree.gen.ts` генерируется плагином) + TanStack Query 5.108.10 (`createAppQueryClient`, devtools в dev), layout с шапкой/подвалом, главная страница `/`, витрина `/ui-kit`, прокси `/api` → API в dev и nginx-прокси в compose (same-origin для cookie-сессии).
- [x] Дизайн-система по скиллу `ui-ux-pro-max`: запрос «saas booking management dashboard» с параметрами `--variance 3 --motion 2 --density 6` → стиль Minimalism & Swiss Style (светлая тема, primary `#2563EB`, accent `#EA580C`, Plus Jakarta Sans, стандартная плотность); результат сохранён в `design-system/hall-booking/MASTER.md`, выбранные токены перенесены в Tailwind `@theme`.
- [x] Tailwind CSS в `apps/web`: Tailwind 4.3.5 (плагин `@tailwindcss/vite`, `@import "tailwindcss"` после `@import "@ui-sdk/core/layer.css"`), токены `@theme` (цвета, шрифт Plus Jakarta Sans через `@fontsource-variable/plus-jakarta-sans`, отступы `xs`–`3xl`, радиусы `control`/`card`, тени), базовые стили, `:focus-visible`, `cursor-pointer`, `prefers-reduced-motion`.
- [x] UI SDK в `apps/web`: `@ui-sdk/core` + `@ui-sdk/react` 0.1.0-beta.26; библиотека `src/components/ui` на поведениях UI SDK и Tailwind — `Button` (+ `buttonClassName`), `Field`/`FieldLabel`/`FieldDescription`/`FieldError`/`Input`, `Dialog*` (+ backdrop), `Popover*`, `Select*`, `Combobox*`, `Tabs*`, `ToastRegion` + `toast`, `Tooltip*`; помощник `mergeClassName` для className-функций UI SDK; примеры — на `/ui-kit`, правила расширения — в `contributing`.
- [x] `apps/docs`: Fumadocs 17.0.7 на Next.js 16.5.3, `basePath /docs`, порт 3002, поиск (`/api/search`), `llms.txt`/`llms-full.txt`/Markdown-экспорт; разделы `index`, `getting-started`, `contributing`, `architecture/overview`, `features`, `integrations`, `adr/004-tailwind-and-ui-sdk`.
- [x] `apps/mock-external`: NestJS 12 (порт 3003), `GET /health`, заглушка веб-страницы `GET /` с адресом API, unit-тесты env, Dockerfile.
- [x] `packages/contracts`: пакет `@booking/contracts` с Zod 4.6.7 (`healthResponseSchema`, `HealthResponse`), сборка `tsc` в `dist`, подключён к `apps/api` и `apps/web` через `workspace:*`.
- [x] `docker-compose.yml`: `postgres` (postgres:17-alpine, healthcheck, volume `postgres_data`), `api` (multi-stage, миграции перед стартом, healthcheck), `web` (nginx:1.29-alpine + прокси `/api`), `docs` (Next.js), `mock-external`; порты 3000/3001/3002/3003/5432, env через `${VAR:-default}`, `depends_on` с healthcheck, общая сеть `booking`.
- [x] Проверено `docker compose up --build`: все сервисы стартуют, `api` и `postgres` healthy; `/api/health` → 200, web `/` и `/ui-kit` → 200 (проверено headless Chrome), web `/api/health` через nginx → 200, docs `/docs/*` → 200, mock `/` и `/health` → 200, миграция `0000_baseline` применена (расширение `btree_gist` установлено).
- [x] Проверены локальные скрипты: `pnpm lint`, `pnpm typecheck`, `pnpm test` (5 + 3 теста), `pnpm build` — зелёные; `pnpm db:migrate` и `pnpm db:seed` работают против PostgreSQL из compose.
- [x] Заведены `AI_USAGE.md` (инструменты, делегирование, проверка) и `TIME_LOG.md` (фактическое время по этапам) — заполняются по ходу работы.

### Документация этапа

- [x] Fumadocs `getting-started`: запуск через Docker Compose, порты и URL, переменные окружения, API и health-check, база данных и миграции, web, docs, mock-external, скрипты, диагностика.
- [x] Fumadocs `contributing`: скиллы и их источники, правила кода, глоссарий, дефолты бизнеса, TSDoc-конвенция с примером и картой модулей, соглашения Tailwind и UI SDK, frontend-соглашения, workflow этапа.
- [x] ADR `adr/004-tailwind-and-ui-sdk`: выбор Tailwind CSS, UI SDK `vercel-labs/ui` и UI UX Pro Max; границы применения (beta-статус UI SDK, обёртки в `components/ui`, токены только через `design-system/hall-booking/MASTER.md` → `@theme`).
- [x] TSDoc с `{@link http://localhost:3002/docs/...}` у экспортируемых функций конфига, health-контроллера, БД-сервиса, mock-сервиса, UI-компонентов и клиентских хелперов; якоря проверены в собранной документации.

---

## Этап 2. Архитектура, доменная модель и контракты

**Требования `DESC.md`:** 4 (модульность, мультитенантность, изоляция, масштабируемость, сопровождаемость), 5 (архитектурные решения — основа для раздела).
**Зависит от:** этапа 1.
**Результат этапа:** зафиксированные архитектура и доменная модель в Fumadocs, пакет контрактов, схема БД из 15 таблиц с миграциями и идемпотентным seed, единые механизмы API (валидация, ошибки, request-id, логи, OpenAPI, tenant-scope, время).

- [x] **Этап 2 завершён** (26.12.2026)

### Архитектура и документация (Fumadocs)

- [x] `architecture/overview`: модульный монолит NestJS (модули `auth`, `businesses`, `halls`, `pricing`, `bookings`, `promos`, `integrations`, аудит через `booking_events`), слои controller → service → domain (чистые функции) → repository (Drizzle), правила границ модулей; почему монолит сейчас и как выделять модули/воркеры в будущем; UI-слой `apps/web` и контракт взаимодействия с API через `packages/contracts`; таблица общих механизмов этапа 2.
- [x] `architecture/domain-model`: ER-диаграмма (Mermaid) и описание 15 сущностей (`users`, `otp_challenges`, `businesses`, `business_members`, `halls`, `hall_schedules`, `pricing_rules`, `bookings`, `booking_events`, `promo_codes`, `promo_redemptions`, `webhook_endpoints`, `webhook_deliveries`, `api_keys`, `idempotency_keys`), enum-ы, связи, инварианты, раздел «Деньги» (`#money`), глоссарий.
- [x] `architecture/multi-tenancy`: общая БД и схема, `business_id` во всех тенантных таблицах, глобальные `users`/`otp_challenges`; tenant-scope в репозиториях и будущих guards (sequence-диаграмма), код этапа 2, путь развития (RLS → schema/database-per-tenant → выделение сервисов).
- [x] `api-reference` (черновик): соглашения (JSON, ISO-8601, копейки), конверт ошибок и таблица кодов, валидация через `StandardSchemaValidationPipe`, `X-Request-Id` и access-log, OpenAPI, черновой перечень эндпоинтов по модулям с этапами, пагинация/фильтры (план), версионирование `/api/integrations/v1/...`, таблица контрактов.
- [x] ADR `adr/001-modular-monolith-and-tenancy`: модульный монолит, общая схема с `business_id`, tenant-scope в коде, WHY не микросервисы/RLS сейчас, последствия и путь развития.
- [x] ADR `adr/002-time-handling`: хранение `timestamptz` в UTC, расписания и тарифы в IANA-таймзоне бизнеса, граница API — ISO-8601, библиотека **Luxon 3.7.2**, единый модуль `apps/api/src/common/time/time.ts` (`toBusinessDateTime`, `getIsoWeekday`, `getMinuteOfDay`, `businessTimeToUtc`) с unit-тестами, включая DST (`Europe/Berlin`).

### Backend и БД

- [x] `packages/contracts`: Zod 4.6.7 схемы (файлы `common`, `errors`, `enums`, `auth`, `business`, `hall`, `pricing`, `booking`, `promo`, `integration`, `health`): DTO и сущности всех модулей, enum-ы, коды ошибок `ERROR_CODES`, схемы webhook-событий и входящих запросов, лимиты длительности брони. Zod 4.2+ реализует Standard Schema и Standard JSON Schema — одни и те же схемы используются для валидации и OpenAPI. Неизвестные ключи во входных DTO вырезаются: `z.object()` (решение согласовано с пользователем; `z.strictObject()` — точечно), для `@Param`/`@Query` — `z.coerce.*`. Сборка `tsconfig.build.json` (спеки не попадают в `dist`). 16 unit-тестов (`contracts.spec.ts`).
- [x] Drizzle: описаны все 15 таблиц (`apps/api/src/database/schema/*.ts`: `users`, `businesses`, `halls`, `pricing`, `bookings` (включая `promo_codes`, `promo_redemptions`, `booking_events`), `integrations`, enum-ы, CHECK/FK/индексы). Миграции: `0000_baseline.sql` (`btree_gist`), `0001_core_schema.sql` (15 таблиц, 8 enum-ов, индексы, FK, CHECK), `0002_bookings_no_overlap.sql` (exclusion-ограничение `bookings_hall_no_overlap` для `confirmed`-броней). Скрипты `db:generate`, `db:migrate`, `db:seed`; идемпотентный seed полного демо-набора: владелец `+79000000001` («Демо-владелец»), бизнес «Demo Studio» (`slug demo-studio`, `Europe/Moscow`), залы «Зал А» (40 мест, 1500 ₽/час), «Зал Б» (25 мест, 1200 ₽/час), «Зал В» (15 мест, 900 ₽/час), расписание 10:00–22:00 на все 7 дней, базовые fallback-правила тарифов, промокод `DEMO10` (−10%, лимит 100); повторный запуск вставляет 0 строк (проверено).
- [x] Единые механизмы API: глобальный встроенный `StandardSchemaValidationPipe` из `@nestjs/common` 12.7.6 с `exceptionFactory` (`createValidationExceptionFactory` → `DomainError('VALIDATION_FAILED', details: [{ path, message }])`), собственный `ZodValidationPipe` не пишется; `DomainError` и `HTTP_STATUS_BY_ERROR_CODE` (все коды из контрактов), `getGenericErrorCodeForHttpStatus`; глобальный `ApiExceptionFilter` (`{ code, message, details?, requestId }`, для неожиданных ошибок — `500 INTERNAL_ERROR` без внутренних деталей, лог со стеком); `requestContextMiddleware` (`X-Request-Id` входящий/UUID, заголовок ответа, JSON access-log); `setupOpenApi` — Swagger UI `/api/docs`, JSON `/api/openapi.json`, YAML `/api/openapi.yaml` вне production (`@nestjs/swagger` 12.2.0 сам конвертирует Zod-схемы через `~standard.jsonSchema`, `standardApiKey` `X-Api-Key`); конфиг из env через Zod (из этапа 1). Проверено интеграционным spec `api-foundation.spec.ts` (Nest testing + supertest): валидация тела и path-параметров, вырезание неизвестных ключей, конверт ошибок, `X-Request-Id`, наличие Zod-схем в OpenAPI-документе.
- [x] Базовые tenant-scoped репозитории и заготовки guard'ов: `RequestActor`, `TenantScope`, `assertResourceInTenant` (чужой бизнес → `DomainError('NOT_FOUND')`), `TenantScopedRepository` (`scopeBusinessId`, `assertEntityInTenant`), `RequestWithContext` (`requestId`, `tenantScope`), `BusinessesRepository` (`isMember(businessId, userId)`, `listMembershipsForUser(userId)`), `BusinessesModule` подключён в `AppModule`. Реальные `AuthGuard` и `BusinessMemberGuard` — в этапе 3 (сейчас нет сессий и тенантных HTTP-эндпоинтов); unit-тесты `tenant-scope.spec.ts`.
- [x] Vitest: unit-тесты для env-конфига (5), кодов ошибок и `DomainError` (`error-codes.spec.ts`), `exceptionFactory`/`mapValidationIssue` (`validation-exception.factory.spec.ts`), tenant-scope (`tenant-scope.spec.ts`), модуля времени (`time.spec.ts`, включая DST), общих API-механизмов (`api-foundation.spec.ts`) — всего 26 тестов в `apps/api` + 16 в `packages/contracts`; все зелёные.

### Документация этапа

- [x] Страницы этапа опубликованы и доступны из навигации Fumadocs: `architecture/overview`, `architecture/domain-model`, `architecture/multi-tenancy`, `api-reference`, `adr/001-modular-monolith-and-tenancy`, `adr/002-time-handling` (+ обновлены `getting-started` с разделом `#demo-data`, `contributing` с соглашениями API, `index`; добавлены заглушки будущих страниц `features/*` и `integrations/*`, чтобы все TSDoc-ссылки вели на существующие якоря).
- [x] TSDoc с `{@link}` у экспортируемых функций конфига, ошибок, валидации, БД, seed, времени, tenant-scope, репозиториев и контрактов; якоря (`#money`, `#tenant-scope`, `#evolution`, `#idempotency`, `#algorithm`, `#demo-data`, `#errors`, `#validation`, `#request-id`, `#openapi`, `#contracts`) проверены в собранной документации.

---

## Этап 3. Аутентификация по телефону (OTP `0000`) и сессии

**Требования `DESC.md`:** 3.1 (регистрация администратора по телефону, тестовый код `0000`), 3.4 (авторизация клиента по телефону), 4 (безопасность).
**Зависит от:** этапов 1–2.
**Результат этапа:** единый вход по телефону (запрос кода → проверка кода `0000` → cookie-сессия) для администратора и клиента; глобальный `AuthGuard` + `@Public()`, `BusinessMemberGuard`, `@CurrentUser()`; страница `/login`, `useSession`, guard'ы `/admin/**`, `/account/**`, `/onboarding`, layout'ы админки и клиента.

- [x] **Этап 3 завершён** (26.12.2026)

### Backend

- [x] Таблицы `users` (`phone` unique, `name` nullable) и `otp_challenges` (`phone`, `code_hash`, `expires_at`, `attempts`, `consumed_at`, `created_at`, индекс `(phone, created_at)`) уже созданы миграцией `0001_core_schema.sql` этапа 2 — дополнительная миграция не потребовалась.
- [x] `POST /api/auth/otp/request` (публичный, `200`): телефон нормализуется на сервере (`phoneInputSchema` → `normalizePhoneInput`: `8 (900) 000-00-01`, `+7 900 000-00-01`, `79000000001`, 10 цифр → `+7XXXXXXXXXX`); создаётся challenge с кодом из `TEST_OTP_CODE` (по умолчанию `0000`), TTL 5 минут (`OTP_TTL_SECONDS`), cooldown 60 секунд (`OTP_RESEND_COOLDOWN_SECONDS`), лимит попыток 5 (`OTP_MAX_ATTEMPTS`); код хранится хешем `salt:sha256(salt + ":" + code)`; при активном cooldown — `429 OTP_RESEND_COOLDOWN` с `details.retryAfterSeconds`; ответ `{ expiresAt, resendAfterSeconds }` (`requestOtpResponseSchema`).
- [x] `POST /api/auth/otp/verify` (публичный, `200`): constant-time проверка (`timingSafeEqual`), срока, попыток и одноразовости (атомарный `UPDATE ... SET consumed_at = now WHERE consumed_at IS NULL`), проверяется последний challenge по телефону; upsert пользователя (`INSERT ... ON CONFLICT (phone) DO NOTHING` + select); сессия — JWT HS256 (`@nestjs/jwt` 12.0.6) в httpOnly cookie `session` (`HttpOnly`, `SameSite=Lax`, `Path=/`, `Max-Age=2592000` = 30 дней; `Secure` по `COOKIE_SECURE` или `NODE_ENV=production`, в Docker Compose `COOKIE_SECURE=false`); секрет `SESSION_SECRET` (≥ 32 символов, dev-значение по умолчанию); ответ `{ user, memberships }` (`authSessionSchema`).
- [x] `POST /api/auth/logout` (публичный, `204`, очищает cookie) и `GET /api/auth/me` (`200`, требует cookie; пользователь и членства в бизнесах через `BusinessesRepository.listMembershipsForUser`; без сессии — `401 UNAUTHORIZED`).
- [x] Guards: глобальный `AuthGuard` через `APP_GUARD` в `AuthModule` (все маршруты защищены по умолчанию; открытые помечаются `@Public()` — `GET /api/health`, `otp/request`, `otp/verify`, `logout`; Swagger UI обслуживается Express-слоем вне Nest-роутера); `BusinessMemberGuard` для маршрутов с `:businessId` (проверка UUID + `BusinessesRepository.isMember`, чужой или невалидный id → `404 BUSINESS_NOT_FOUND`, успех → `request.tenantScope = { businessId, userId }`; подключается в этапе 4); декоратор `@CurrentUser()`; в `RequestWithContext` добавлены `actor` и `tenantScope`.
- [x] Доменные ошибки `OTP_INVALID_CODE`, `OTP_EXPIRED`, `OTP_TOO_MANY_ATTEMPTS`, `OTP_RESEND_COOLDOWN`, `UNAUTHORIZED`, `FORBIDDEN` — в `ERROR_CODES` и `HTTP_STATUS_BY_ERROR_CODE` (400 / 429 / 401 / 403).
- [x] Доменные pure-функции OTP (`apps/api/src/modules/auth/domain/otp.ts`): `createOtpCodeHash`, `verifyOtpCodeHash`, `calculateOtpExpiresAt`, `isOtpChallengeExpired`, `isOtpCooldownActive`, `getOtpRetryAfterSeconds`, `hasOtpAttemptsLeft`, `decideOtpVerification` (порядок: `not_found` → `already_used` → `too_many_attempts` → `expired` → `code_mismatch` → `verified`); нормализация телефона — `normalizePhoneInput` и `phoneInputSchema` в `@booking/contracts`; парсинг `Cookie` — `parseCookieHeader` (`common/http/cookie-header.ts`).

### Frontend

- [x] Страница `/login`: шаг 1 — телефон с маской `+7 (900) 000-00-00` (локальная проверка `normalizePhoneInput`), шаг 2 — код из 4 цифр (UI SDK OTP Input) с подсказкой «тестовый код 0000», русские ошибки по кодам API (`getAuthErrorMessage`), таймер повторной отправки и кнопка «Отправить код ещё раз»; после входа: безопасный внутренний `redirect` приоритетнее для всех, иначе членства → `/admin`, нет → `/onboarding` (`resolvePostLoginPath`, `isSafeRedirectPath`).
- [x] Формы входа на компонентах `components/ui` (UI SDK + Tailwind): `Field`/`Input` с маской, новые `OtpInput`/`OtpInputGroup`/`OtpInputSlot` (+ демо на `/ui-kit`), pending-состояния, автофокус, отправка с клавиатуры.
- [x] Хук `useSession` на TanStack Query (`sessionQueryOptions`, ключ `['auth', 'session']`, `401` → `null`), `useRequestOtp`, `useVerifyOtp` (кладёт сессию в кэш), `useLogout` (очищает кэш); `beforeLoad`-guards TanStack Router для `/admin/**`, `/account/**`, `/onboarding` с редиректом на `/login?redirect=...`; `RouterContext` с общим `appQueryClient` (`createRootRouteWithContext`); выход из аккаунта в шапке (`UserMenu`); `apiFetch`/`ApiRequestError`.
- [x] Базовые layout'ы админки (`/admin`, `/admin/`) и клиента (`/account`, `/account/`) на `ShellLayout`: шапка с телефоном и кнопкой «Выйти», навигация-заглушка с пометками этапов, состояния загрузки/ошибок; `/admin` показывает бизнесы пользователя (владелец из seed видит «Demo Studio», роль «Владелец»), `/onboarding` — заглушка визарда этапа 4.

### Тесты

- [x] Unit-тесты OTP-логики (`otp.spec.ts`): истечение срока, лимит попыток, одноразовость, cooldown, retry-after, хеширование и constant-time проверка, все ветки `decideOtpVerification`; нормализация телефона и `phoneInputSchema` — в `packages/contracts/src/contracts.spec.ts`; `cookie-header.spec.ts`, `auth.guard.spec.ts`, `business-member.guard.spec.ts`; HTTP-поток `auth.controller.spec.ts` (`@nestjs/testing` + supertest, фейковые репозитории): request → cooldown 429 → неверный код → verify + cookie (`HttpOnly`, `SameSite=Lax`, `Max-Age=2592000`) → `/me` → logout → повторный код; лимит 5 попыток; истёкший код и повторная отправка; членства и повторный вход тем же пользователем; валидация телефона. Итого 30 тестов API + 18 contracts + 3 mock — все зелёные.

### Документация и TSDoc

- [x] Fumadocs `features/auth`: поток входа (sequence-диаграмма), эндпоинты, нормализация телефона (`#phone`), тестовый код и лимиты (`#limits`), ошибки (`#errors`), cookie-сессия (`#session`), guards и публичные маршруты (`#guards`, `#public-routes`), frontend (`#frontend`), ограничения безопасности, тесты; обновлены `api-reference` (авторизация — реализовано), `getting-started` (env: `SESSION_SECRET`, `COOKIE_SECURE`), `contributing`, `index`.
- [x] TSDoc с `{@link http://localhost:3002/docs/features/auth...}` у доменных функций OTP, `AuthService`, `SessionService`, guard'ов, декораторов, контроллера, `normalizePhoneInput`/`phoneInputSchema`, `apiFetch` и frontend-хуков/хелперов; якоря проверены в собранной документации.

---

## Этап 4. Бизнес, залы, расписание и онбординг (3.1)

**Требования `DESC.md`:** 3.1 (создание бизнеса; несколько залов; рабочие дни и время; простота настройки), 3.4 (уникальная публичная ссылка), 4 (изоляция данных).
**Зависит от:** этапа 3.
**Результат этапа:** администратор проходит путь «вход → создание бизнеса → зал → расписание → базовый тариф → готово», управляет залами и расписанием; у бизнеса есть уникальный slug публичной ссылки.

- [x] **Этап 4 завершён** (26.12.2026)

### Backend

- [x] Миграции: `businesses` (`name`, `slug` unique, `timezone` IANA, `owner_user_id`), `business_members` (`business_id`, `user_id`, `role`), `halls` (`business_id`, `name`, `description`, `capacity` nullable, `sort_order`, `is_active`), `hall_schedules` (`hall_id`, `day_of_week` 1–7, `is_working`, `opens_at_minute`, `closes_at_minute`).
- [x] `POST /api/businesses` (бизнес + membership `owner` в одной транзакции), `GET /api/businesses/mine`, `GET /api/businesses/:businessId`, `PATCH /api/businesses/:businessId` (название, таймзона, slug).
- [x] Slug: генерация/валидация (lowercase latin, цифры, дефис, 3–40 символов, reserved-слова, уникальность), проверка доступности, публичный URL `http://localhost:3001/book/<slug>`, предупреждение при смене slug.
- [x] Halls CRUD: `GET/POST /api/businesses/:businessId/halls`, `GET/PATCH/DELETE /api/businesses/:businessId/halls/:hallId` (удаление = деактивация `is_active`); при создании зала создаются расписание по умолчанию и базовое тарифное правило (ставка из запроса или значение по умолчанию).
- [x] Расписание: `GET/PUT /api/businesses/:businessId/halls/:hallId/schedule` — 7 дней (`is_working`, `opensAt`, `closesAt` в таймзоне бизнеса); валидация `opensAt < closesAt` для рабочих дней.
- [x] Доменные pure-функции расписания: рабочие интервалы на дату в таймзоне бизнеса, проверка вхождения интервала в рабочее время.
- [x] Tenant isolation: бизнес, залы и расписания доступны только участникам бизнеса; чужие идентификаторы → 404/403.

### Frontend

- [x] `/onboarding`: визард «Название и slug → первый зал → рабочие дни и часы → базовый тариф → готово» с индикатором прогресса, дефолтами (10:00–22:00, разумные дни/ставка), кнопками «Назад/Далее», проверкой slug и переходом в календарь.
- [x] `/admin/$businessId/halls`: список залов, создание/редактирование в диалоге, деактивация/активация, переходы к расписанию и тарифам.
- [x] Редактор расписания зала: 7 дней, переключатель рабочего дня, время открытия/закрытия, копирование на все дни, валидация.
- [x] `/admin/$businessId/settings`: название, таймзона, slug, публичная ссылка с кнопкой «Скопировать».
- [x] Переключатель бизнесов в шапке (если у пользователя несколько членств) и заглушки будущих разделов админки.
- [x] TanStack Query: query-ключи, мутации и инвалидации для business/halls/schedule, единая обработка ошибок.

### Тесты

- [x] Unit-тесты расписания (Vitest): закрытый день, границы рабочего интервала, выход за интервал, разные дни недели, невалидный интервал.
- [x] Unit-тесты slug (валидация, нормализация, reserved-слова).

### Документация и TSDoc

- [x] Fumadocs `features/onboarding`, `features/businesses-and-halls`, `features/schedule` (модель расписания, ограничение «один интервал на день», таймзона).
- [x] TSDoc с `{@link http://localhost:3002/docs/features/...}` у функций расписания/slug, сервисов и хуков этапа.

---

## Этап 5. Тарифная сетка и расчёт стоимости (3.3)

**Требования `DESC.md`:** 3.3 (стоимость от зала, дня недели, времени суток, продолжительности; автоматический расчёт при пересечении тарифных интервалов), 3.2 (бронирование разной продолжительности).
**Зависит от:** этапа 4.
**Результат этапа:** настраиваемые правила цен для каждого зала, детерминированный алгоритм расчёта с разбивкой по сегментам, API котировки, редактор тарифов и калькулятор в админке, unit-тесты алгоритма.

- [x] **Этап 5 завершён** (26.12.2026)

### Backend

- [x] Миграция `pricing_rules`: `id`, `business_id`, `hall_id`, `day_of_week` (1–7, nullable = любой день), `starts_at_minute`, `ends_at_minute` (0–1440, время суток в таймзоне бизнеса), `duration_from_minutes` (порог тарифного уровня, ≥ 0), `price_per_hour` (целое, копейки), timestamps; индексы по `hall_id`.
- [x] CRUD: `GET/POST /api/businesses/:businessId/halls/:hallId/pricing-rules`, `PATCH/DELETE /api/businesses/:businessId/halls/:hallId/pricing-rules/:ruleId`; у каждого зала есть fallback-правило «базовый тариф» (все дни, 00:00–24:00, от 0 минут).
- [x] Валидация правил: `starts_at_minute < ends_at_minute`, `price_per_hour ≥ 0`, `duration_from_minutes ≥ 0`; запрет неоднозначных пересечений правил с одинаковой специфичностью (день + порог длительности + время); предупреждение о непокрытых интервалах/днях.
- [x] Доменный модуль расчёта (чистые функции):
  - разбиение брони `[startsAt, endsAt)` по границам дней и границам тарифных интервалов в таймзоне бизнеса;
  - выбор правила для сегмента: зал совпадает, день недели (специфичный день важнее «любого»), сегмент покрыт окном `[starts_at_minute, ends_at_minute)`, `duration_from_minutes ≤ общая длительность брони`; среди подходящих выбирается правило с максимальным `duration_from_minutes`; если правила нет — ошибка `PRICING_RULE_MISSING`;
  - расчёт: накопление в точных единицах «копейка × минута», итог округляется half-up до копейки (`baseAmount`); результат одинаков для quote и для создания брони.
- [x] `POST /api/businesses/:businessId/pricing/quote` и публичный `POST /api/public/businesses/:slug/pricing/quote`: запрос `{ hallId, startsAt, endsAt }`, ответ `{ baseAmount, totalMinutes, segments: [{ from, to, dayOfWeek, pricingRuleId, pricePerHour, minutes, amount }] }`; ошибки `HALL_NOT_FOUND`, `INVALID_TIME_RANGE`, `PRICING_RULE_MISSING`.

### Frontend

- [x] `/admin/$businessId/halls/$hallId/pricing`: сетка/таблица правил по дням и интервалам, добавление/редактирование/удаление, подсказки по специфичности, подсветка конфликтов и непокрытых зон.
- [x] Калькулятор-превью: зал, дата/время начала и окончания (или длительность) → итог и разбивка по сегментам из quote API.
- [x] TanStack Query: ключи, мутации и инвалидация для правил и quote.

### Тесты

- [x] Unit-тесты алгоритма (Vitest): несколько тарифных интервалов в одной брони; переход через полночь и смена дня недели; будни/выходные; разные пороги длительности; границы минут; неполный час и округление half-up; fallback-правило; касание границ сегментов; отсутствие правила → `PRICING_RULE_MISSING`; невалидный диапазон → `INVALID_TIME_RANGE`.

### Документация и TSDoc

- [x] Fumadocs `features/pricing`: модель `pricing_rules`, порядок выбора правила (специфичность), алгоритм разбиения, политика округления, примеры расчёта (включая пересечение интервалов и смену дня), ограничения, коды ошибок.
- [x] TSDoc с `{@link http://localhost:3002/docs/features/pricing#algorithm}` у функций расчёта, валидации правил и сервиса котировки.

---

## Этап 6. Бронирование и календарь администратора (3.2)

**Требования `DESC.md`:** 3.2 (единый календарь всех залов; свободное и занятое время; разная продолжительность; создание, перенос, отмена админом; предотвращение пересечений одного зала; освобождение времени после отмены), 4 (целостность данных).
**Зависит от:** этапов 4–5.
**Результат этапа:** доменная логика бронирования с unit-тестами, API и UI единого календаря, в котором администратор видит все залы, создаёт, переносит и отменяет брони без пересечений.

- [x] **Этап 6 завершён** (26.12.2026)

### Backend

- [x] Миграция `bookings`: `id`, `business_id`, `hall_id`, `client_user_id` nullable, `client_name`, `client_phone`, `created_by_user_id`, `starts_at`, `ends_at` (`timestamptz`), `status` (`confirmed` | `completed` | `cancelled` | `no_show`), `source` (`admin` | `public` | `external`), `base_amount`, `discount_amount`, `total_amount`, `promo_code_id` nullable, `version`, `cancelled_at`, `created_at`, `updated_at`; индексы `(hall_id, starts_at)`, `(business_id, starts_at)`, `(client_user_id, starts_at)`.
- [x] Ограничение целостности в БД: `EXCLUDE USING gist (hall_id WITH =, tstzrange(starts_at, ends_at, '[)') WITH &&) WHERE (status = 'confirmed')`; нарушение маппится в `409 BOOKING_SLOT_TAKEN`.
- [x] Миграция `booking_events` (`booking_id`, `business_id`, `type`: created/updated/cancelled/status_changed, `actor_type`: admin/client/system/external, `actor_user_id`, `payload`, `created_at`); запись событий в тех же транзакциях, что и изменение брони.
- [x] Доменный модуль (чистые функции + сервис):
  - интервал `[startsAt, endsAt)`: `startsAt < endsAt`, длительность от 30 минут до 24 часов;
  - проверка вхождения в рабочее время зала (расписание + таймзона бизнеса);
  - пересечения только с `confirmed`-бронями того же зала; касание границ (`end == start`) пересечением не является; другой зал — не пересечение; `cancelled`/`completed`/`no_show` слот не блокируют;
  - статусная модель: `cancelled`, `completed`, `no_show` терминальны; перенос и отмена — только для `confirmed`; отмена клиентом — только до начала;
  - `availableSlots`: свободные интервалы = рабочее окно минус занятые `confirmed`-брони (переиспользуется календарём и публичной страницей).
- [x] Админский API: `GET /api/businesses/:businessId/bookings?from=&to=&hallId=`, `POST /api/businesses/:businessId/bookings` (зал, интервал, имя/телефон клиента, цена из расчётного модуля), `PATCH /api/businesses/:businessId/bookings/:bookingId` (перенос: новые `startsAt/endsAt`, пересчёт стоимости, проверка пересечений без учёта самой брони), `POST /api/businesses/:businessId/bookings/:bookingId/cancel` (статус `cancelled`, `cancelled_at`, слот освобождается); всё в транзакциях, с `booking_events` и понятными кодами 409/422.
- [x] `GET /api/businesses/:businessId/availability?from=&to=&hallId=` — занятые и свободные интервалы по залам на основе расписания и `confirmed`-броней.

### Frontend

- [x] `/admin/$businessId/calendar`: единый календарь всех активных залов — переключатель день/неделя, навигация по датам, временная ось с шагом 30 минут, колонки/строки залов, блоки броней, видимое свободное время, индикатор текущего времени, таймзона бизнеса.
- [x] Создание брони кликом по свободному слоту: диалог с предзаполненными залом и временем, выбор окончания/длительности, имя и телефон клиента, расчёт стоимости (quote), обработка 409 с обновлением сетки.
- [x] Карточка брони: клиент, зал, интервал, длительность, стоимость, статус, источник; действия «Перенести» (диалог с новыми датой/временем/длительностью и пересчитанной ценой) и «Отменить» (подтверждение; после отмены слот снова свободен).
- [x] Диалоги создания/переноса/отмены и поповер карточки брони построены на `components/ui` (Dialog/Popover из UI SDK): захват и возврат фокуса, закрытие по Esc и клику вне, управление с клавиатуры; стилизация — Tailwind-токены.
- [x] TanStack Query: запросы календаря по диапазону, мутации, инвалидация календаря и доступности, фоновое обновление, единая обработка 409.
- [x] Адаптивность (десктоп — приоритет; мобильный — дневной режим/список), состояния загрузки/пусто/ошибка.

### Тесты

- [x] Unit-тесты пересечений (Vitest): полное, частичное и вложенное пересечение; касание границ; разные залы; отменённые/завершённые брони не блокируют.
- [x] Unit-тесты переноса: конфликт с чужой бронью — ошибка; пересечение со своим прежним слотом — допустимо; отмена освобождает слот.
- [x] Unit-тесты ограничений: выход за рабочие часы, закрытый день, нулевая/отрицательная длительность, конец раньше начала, слишком короткая/длинная бронь.
- [x] Unit-тесты `availableSlots`: несколько броней, брони вплотную, пустой день, закрытый день.
- [x] Unit-тесты статусной модели: допустимые и недопустимые переходы.

### Документация и TSDoc

- [x] Fumadocs `features/booking-rules` (интервал `[start, end)`, пересечения, статусы и переходы, перенос/отмена, таймзона, ограничения длительности, exclusion constraint) и `features/admin-calendar` (сценарии и описание UI).
- [x] TSDoc с `{@link http://localhost:3002/docs/features/booking-rules}` у доменных функций и методов сервиса бронирования.

---

## Этап 7. Клиентская часть: публичная страница и личный кабинет (3.4)

**Требования `DESC.md`:** 3.4 (уникальная публичная ссылка; просмотр залов, свободного времени и стоимости; самостоятельное бронирование; авторизация по телефону; личный кабинет с просмотром и отменой своих броней в разных компаниях), 3.2 (пересечения и отмена для клиентских броней).
**Зависит от:** этапов 3–6.
**Результат этапа:** клиент по ссылке `/book/<slug>` видит залы, свободное время и цену, бронирует после входа по телефону; в `/account/bookings` видит и отменяет свои брони во всех компаниях.

- [x] **Этап 7 завершён** (26.12.2026)

### Backend

- [x] Публичные эндпоинты (без авторизации, только активные данные): `GET /api/public/businesses/:slug` (бизнес, залы, расписание), `GET /api/public/businesses/:slug/availability?hallId=&from=&to=` (свободные интервалы); quote уже реализован в этапе 5; персональные данные других клиентов не возвращаются.
- [x] `POST /api/public/businesses/:slug/bookings` (только аутентифицированный клиент): зал, интервал, имя; цена считается на сервере; проверка рабочего времени, пересечений и ограничений тарифа; транзакция + exclusion constraint; `source: 'public'`, `booking_events`, `409 BOOKING_SLOT_TAKEN` при гонке.
- [x] Клиентский API: `GET /api/me/bookings` (все брони пользователя по всем бизнесам с названием бизнеса и зала, сортировка по началу, фильтр upcoming/past/cancelled), `GET /api/me/bookings/:bookingId`, `POST /api/me/bookings/:bookingId/cancel` (только своя бронь, только `confirmed` и до начала; слот освобождается).
- [x] Доменные правила клиентской отмены и доступа вынесены в pure-функции (для unit-тестов).

### Frontend

- [x] `/book/$slug`: шапка бизнеса, выбор зала (название, описание, вместимость), выбор даты, свободные интервалы/слоты зала, выбор начала и длительности в пределах свободного интервала, автоматическая цена с разбивкой (quote), таймзона бизнеса, пустые состояния «нет свободного времени», 404 для неизвестного slug.
- [x] Оформление брони: имя и телефон → если не авторизован, инлайн OTP-flow (код `0000`) без ухода в онбординг → подтверждение с итоговой ценой → экран успеха с деталями и ссылкой в личный кабинет; при 409 — понятное сообщение и обновление доступности.
- [x] `/account/bookings`: guard авторизации (редирект на `/login?redirect=/account/bookings`), список своих броней по всем бизнесам (бизнес, зал, дата/время в таймзоне бизнеса, длительность, стоимость, статус), фильтры «Предстоящие / Прошедшие / Отменённые», кнопка «Отменить» с подтверждением и обновлением списка.
- [x] Ссылка на публичную страницу из настроек бизнеса ведёт на `/book/$slug`; клиентская и админская части видят одни и те же брони и статусы.
- [x] Клиентские страницы собраны на `components/ui` (UI SDK + Tailwind): выбор зала/даты и слотов, инлайн-форма OTP, диалог подтверждения отмены, тосты результата.
- [x] Мобильный приоритет для клиентских страниц (Tailwind breakpoints), состояния загрузки/ошибок, русские тексты.

### Тесты

- [x] Unit-тесты правил клиентской отмены: только своя бронь, только `confirmed`, только до начала.
- [x] Unit-тесты переиспользуемых функций доступности/квоты для публичного сценария (границы, занятые интервалы).

### Документация и TSDoc

- [x] Fumadocs `features/public-booking` (поток клиента, публичные эндпоинты, ограничения) и `features/client-account` (личный кабинет, отмена, выборка по всем бизнесам).
- [x] TSDoc с `{@link http://localhost:3002/docs/features/public-booking}` и `.../client-account` у сервисов, функций и хуков этапа.

---

## Этап 8. Промокоды и скидки (3.6 — выбранная опция)

**Требования `DESC.md`:** 3.6 (промокоды и скидки — выбрано), 3.2/3.4 (учёт цены при создании, переносе и отмене), 4 (целостность данных).
**Зависит от:** этапов 5–7.
**Результат этапа:** администратор управляет промокодами; промокод применяется при бронировании в админке и на публичной странице, скидка отображается в цене и корректно пересчитывается при переносе и отмене.

- [x] **Этап 8 завершён** (26.12.2026)

### Backend

- [x] Миграции: `promo_codes` (`id`, `business_id`, `code` unique per business в нормализованном виде, `discount_type`: `percent` | `fixed`, `discount_value`, `valid_from`/`valid_to` nullable, `max_uses` nullable, `used_count` default 0, `min_booking_amount` nullable, `is_active`, timestamps) и `promo_redemptions` (`id`, `promo_code_id`, `booking_id` unique, `client_user_id` nullable, `discount_amount`, `created_at`, `released_at` nullable).
- [x] CRUD: `GET/POST /api/businesses/:businessId/promo-codes`, `PATCH/DELETE /api/businesses/:businessId/promo-codes/:promoCodeId`; валидация (`percent` 1–100, `fixed ≥ 0`, даты, лимиты), нормализация кода (trim + upper-case).
- [x] Доменные функции: проверка применимости (активен, срок, `used_count < max_uses`, `baseAmount ≥ min_booking_amount`); расчёт скидки (`percent`: half-up(`base × percent / 100`); `fixed`: `min(value, base)`); итог `total = base − discount ≥ 0`; один промокод на бронь.
- [x] Применение в админском и публичном создании брони и в quote (`promoCode?`): атомарное списание лимита (`UPDATE ... SET used_count = used_count + 1 WHERE ... RETURNING`), запись `promo_redemption` и брони в одной транзакции; ошибки `PROMO_CODE_NOT_FOUND`, `PROMO_CODE_INACTIVE`, `PROMO_CODE_EXPIRED`, `PROMO_CODE_LIMIT_REACHED`, `PROMO_CODE_MIN_AMOUNT`.
- [x] Политика переноса брони: базовая стоимость пересчитывается от нового интервала; скидка пересчитывается с тем же промокодом (`percent` — от новой базы, `fixed` — `min(value, base)`), срок и лимит повторно не проверяются (промокод уже закреплён за бронью); итог обновляется.
- [x] Политика отмены: `promo_redemption.released_at` заполняется, `used_count` уменьшается атомарно (не ниже 0); код снова доступен в пределах лимита.

### Frontend

- [x] `/admin/$businessId/promo-codes`: список (код, тип, значение, срок, использование `used/max`, активность), создание/редактирование/деактивация, копирование кода, понятные ошибки валидации.
- [x] Поле промокода в диалогах создания/переноса брони админом и на публичной странице: пересчёт quote с показом «Скидка −X ₽» и «Итого Y ₽», понятные ошибки, сброс скидки при удалении кода.
- [x] Отображение скидки в карточке брони календаря, списке броней и в `/account/bookings`.

### Тесты

- [x] Unit-тесты расчёта скидок (Vitest): percent и fixed, округление half-up, скидка больше базы (итог 0), `min_booking_amount`, лимит использований, повторное использование, отмена освобождает лимит, перенос пересчитывает скидку, неактивный/просроченный код.

### Документация и TSDoc

- [x] Fumadocs `features/promo-codes`: модель, типы скидок, правила применимости, политика переноса и отмены, лимиты, ошибки, примеры.
- [x] TSDoc с `{@link http://localhost:3002/docs/features/promo-codes}` у функций расчёта/применения скидок и сервиса промокодов.

---

## Этап 9. Интеграции: исходящие webhooks, входящие события, mock-сервис (3.5)

**Требования `DESC.md`:** 3.5 (двустороннее взаимодействие через API и webhooks; исходящие: создание/изменение/отмена; входящие: изменение статуса/отмена; ошибки, повторные события, защита от дублирования; имитация внешней системы), 4 (надёжность интеграций).
**Зависит от:** этапов 6–8.
**Результат этапа:** транзакционный outbox и воркер доставки webhooks с подписью и ретраями; входящий API с API-ключами и идемпотентностью; приложение `apps/mock-external` для демонстрации полного двустороннего обмена.

- [x] **Этап 9 завершён** (26.12.2026)

### Backend: модель и исходящие события

- [x] Миграции: `webhook_endpoints` (`id`, `business_id`, `url`, `secret`, `events`, `is_active`, timestamps); `webhook_deliveries` (`id`, `endpoint_id`, `business_id`, `event_id` unique, `event_type`, `payload` jsonb, `status`: `pending` | `delivered` | `failed`, `attempts`, `next_attempt_at`, `last_response_status`, `last_error`, `delivered_at`, timestamps; индексы по `status`/`next_attempt_at`); `api_keys` (`id`, `business_id`, `name`, `key_prefix`, `key_hash` unique, `last_used_at`, `revoked_at`); `idempotency_keys` (`id`, `business_id`, `key`, `request_hash`, `response_status`, `response_body`, `created_at`, unique `(business_id, key)`).
- [x] События `booking.created`, `booking.updated`, `booking.cancelled`; конверт `{ id, type, occurredAt, businessId, data: { booking } }`; Zod-схемы в `packages/contracts`; запись в outbox в той же транзакции, что и изменение брони (создание — `created`, перенос — `updated`, отмена из любого источника — `cancelled`); события публикуются и при изменениях из внешней системы.
- [x] Воркер доставки (в `apps/api`, интервальный): выборка `FOR UPDATE SKIP LOCKED`, HTTP POST с таймаутом; заголовки `X-Webhook-Id`, `X-Webhook-Timestamp`, `X-Webhook-Signature: sha256=<hex HMAC_SHA256(secret, timestamp + "." + rawBody)>`; успех — 2xx; ретраи с экспоненциальной задержкой (5 с → 30 с → 2 мин → 10 мин → 30 мин), максимум 6 попыток, затем `failed` (dead letter) с ручной переотправкой; логирование таймаутов, сетевых и HTTP-ошибок.
- [x] Админский API: `GET/POST /api/businesses/:businessId/webhook-endpoints`, `PATCH/DELETE .../:endpointId` (URL, события, активность, ротация секрета), `GET /api/businesses/:businessId/webhook-deliveries?status=&eventType=`, `POST /api/businesses/:businessId/webhook-deliveries/:deliveryId/retry`, `GET/POST /api/businesses/:businessId/api-keys`, `DELETE /api/businesses/:businessId/api-keys/:apiKeyId` (отзыв); секрет и ключ показываются один раз при создании.

### Backend: входящие события и идемпотентность

- [x] Входящий API (аутентификация `X-Api-Key`, ключ хранится хешированным; бронь ищется только в бизнесе ключа, иначе 404):
  - `PATCH /api/integrations/v1/bookings/:bookingId/status` — перевод `confirmed` → `completed` или `no_show`;
  - `POST /api/integrations/v1/bookings/:bookingId/cancel` — отмена из внешней системы (освобождает слот, `cancelled_at`, событие `booking.cancelled`).
- [x] Идемпотентность и защита от дублей: обязательный `Idempotency-Key` для входящих мутаций; повтор с тем же ключом и тем же телом → сохранённый ответ без повторной операции; тот же ключ с другим телом → `409 IDEMPOTENCY_KEY_REUSED`; повтор события при уже достигнутом целевом статусе с новым ключом → `200` без нового изменения и без дубля события; конкурентные вызовы — транзакция + `SELECT ... FOR UPDATE` по строке брони; недопустимый переход → `409 INVALID_STATUS_TRANSITION`; запись в `booking_events` с `actor_type: 'external'`.

### Mock-external (`apps/mock-external`)

- [x] `POST /webhooks/booking`: приём событий из нашего API, проверка подписи, дедупликация по `X-Webhook-Id` (повтор помечается `duplicate` и не обрабатывается), журнал (тип, бронь, payload, статус подписи, время, попытки).
- [x] UI (порт 3003, русский): настройки подключения (URL нашего API, `X-Api-Key`, `businessId`, секрет проверки подписи — из env или формы); список полученных событий/броней; действия «Завершить (completed)», «Неявка (no_show)», «Отменить из внешней системы» с `Idempotency-Key`; кнопки «Повторить с тем же ключом» (идемпотентность) и «Отправить с новым ключом» (повторное событие); показ ответа API и ошибок.
- [x] Docker Compose: сервис `mock-external` (порт 3003) в общей сети; в доках и seed — готовый сценарий настройки (URL webhook `http://mock-external:3003/webhooks/booking`, ключ из админки).

### Frontend (админка)

- [x] `/admin/$businessId/integrations`: вкладка «Webhooks» (endpoints: URL, события, секрет, вкл/выкл, ротация; журнал доставок с фильтрами, просмотр payload и ответа, повторная доставка), вкладка «API-ключи» (создание, показ ключа один раз, отзыв), подсказка про `mock-external`.
- [x] UI-элементы интеграций на `components/ui`: Tabs (UI SDK selection/клавиатура), таблицы доставок, Dialog просмотра payload, Toast об успешной переотправке.

### Тесты

- [x] Unit-тесты (Vitest): подпись HMAC (детерминированный вектор), расчёт задержек ретраев, конечный автомат статусов и матрица переходов, идемпотентность (тот же ключ и тело → replay; тот же ключ и другое тело → конфликт; целевой статус достигнут → no-op), формирование конвертов событий.

### Документация и TSDoc

- [x] Fumadocs `integrations/outgoing-webhooks` (события и примеры payload, заголовки, проверка подписи с примером кода, ретраи/backoff, dead letter, ручная переотправка), `integrations/incoming-api` (аутентификация, эндпоинты, матрица переходов, идемпотентность, коды ошибок, curl-примеры), `integrations/mock-external` (запуск, настройка, пошаговый сценарий обмена, sequence-диаграмма).
- [x] ADR `adr/003-transactional-outbox`.
- [x] TSDoc с `{@link http://localhost:3002/docs/integrations/...}` у воркера, функций подписи, сервисов идемпотентности и переходов статусов.

---

## Этап 10. Надёжность, безопасность и UX-полировка (4)

**Требования `DESC.md`:** 4 (изоляция данных, безопасность, целостность, надёжность, масштабируемость), 3.1 (простота и понятность), 8 (удобство интерфейса).
**Зависит от:** этапов 3–9.
**Результат этапа:** проверенные негативные сценарии доступа, устойчивость к ошибкам и гонкам, единый UX и пройденный ручной сквозной smoke-сценарий.

- [x] **Этап 10 завершён** (26.12.2026)

### Безопасность и изоляция данных

- [x] Аудит tenant isolation: каждый админский/клиентский эндпоинт проверяет membership или владение ресурсом; негативные проверки (чужой `businessId`, чужой `hallId`, чужая бронь, клиент на админском эндпоинте, невалидный/отозванный API-ключ, неверная подпись) и таблица проверок в доках.
- [x] Сессии и доступы: флаги cookie (httpOnly, SameSite=Lax, Secure в production), проверка Origin для мутаций, rate limiting на OTP и входящий API, хеширование API-ключей и OTP-кодов, секреты только из env, CORS только для разрешённых origin (основной путь — same-origin через прокси).
- [x] Валидация и ошибки: все входы через Zod-схемы, единый формат ошибок, без stack trace и деталей БД в ответах, `helmet`, лимит размера тела запроса.

### Надёжность и производительность

- [x] Транзакции на всех критических операциях (бизнес + владелец, бронь + события, перенос + события, отмена + освобождение слота, промокод + бронь, входящее событие + идемпотентность); проверка миграций «с нуля» и идемпотентности seed.
- [x] Индексы под основные запросы (брони по залу/бизнесу/клиенту и времени, доставки по статусу/`next_attempt_at`, промокоды по `business_id` + `code`, членства по `user_id`); проверка планов ключевых запросов.
- [x] Healthcheck `GET /api/health` с проверкой БД, graceful shutdown, поведение при недоступности Postgres или mock-сервиса, логи с request-id и контекстом ошибок; воркер не роняет API при недоступности получателя.
- [x] Проверка гонок: два одновременных запроса на один слот (API + ограничение БД), повтор входящего webhook с тем же `Idempotency-Key`, параллельные отмена и перенос.

### UX

- [x] UX-ревизия по скиллу `ui-ux-pro-max` (поиск по доменам `ux`, `style`, `typography`, `chart` и пре-деливери чек-лист из `design-system/hall-booking/MASTER.md`): контраст текста и элементов, состояния hover/focus/disabled/loading, анимации и `prefers-reduced-motion`, z-index, пустые состояния, анти-паттерны; найденные проблемы исправлены, отклонения от `MASTER.md` обоснованы.
- [x] Единая визуальная система на Tailwind-токенах (`@theme` из `design-system/hall-booking/MASTER.md`: цвета, отступы, типографика; состояния кнопок и полей), все интерактивные элементы — из `components/ui` (UI SDK behaviors + Tailwind), тосты уведомлений; русские тексты без англицизмов в UI, понятные сообщения ошибок API.
- [x] `errorComponent` и `notFoundComponent` в TanStack Router, скелетоны загрузки и пустые состояния на всех страницах; аудит доступности: фокус-стили, клавиатурная навигация в Dialog/Popover/Select/Tabs, возврат фокуса, `aria-*` от UI SDK, адаптивность основных сценариев.
- [x] Ручной сквозной smoke-сценарий (чек-лист в доках с результатом): вход админа → онбординг (бизнес, зал, расписание, базовый тариф) → правило тарифа → создание брони → попытка пересечения (409) → перенос → отмена (слот свободен) → публичная ссылка → бронирование клиентом с OTP → личный кабинет и отмена → промокод (скидка, лимит, отмена) → webhook в mock → входящая смена статуса/отмена → повтор с тем же ключом (идемпотентность) → перезапуск compose (данные на месте).

### Документация и TSDoc

- [x] Fumadocs `architecture/security`, `architecture/reliability` (целостность, exclusion constraint, транзакции, outbox, индексы), `testing` (что покрыто unit-тестами и что проверяется вручную), `troubleshooting` (типичные проблемы запуска, портов, миграций).
- [x] TSDoc с `{@link http://localhost:3002/docs/...}` у новых и изменённых функций.

---

## Этап 11. Документация, обоснование решений и сдача (разделы 5–6)

**Требования `DESC.md`:** 5 (стек, архитектура, ограничения, развитие, переход с Bukza, оценка сроков и ресурсов), 6 (исходный код, работающий прототип/инструкция запуска, описание архитектуры, ИИ, фактическое время), 7 (обозначить нереализованное).
**Зависит от:** этапов 1–10.
**Результат этапа:** полный комплект поставки: README, Fumadocs со всеми разделами, обоснование решений, план миграции с Bukza, оценка, журналы ИИ и времени, проверенный чистый запуск.

- [x] **Этап 11 завершён** (26.12.2026)

### Документация и поставка

- [x] `README.md` (русский): описание продукта и возможностей, схема архитектуры и ссылки на Fumadocs, быстрый старт (`cp .env.example .env` → `docker compose up --build`), порты и URL (web 3001, api 3000, docs 3002, mock-external 3003), демо-данные и как ими пользоваться, команды разработки, структура репозитория, «реализовано / не реализовано», ссылки на разделы 5–6. Также добавлен корневой `VERIFICATION.md` — пошаговый флоу проверки приложения (REVS №17).
- [x] Fumadocs: финальная навигация и вычитка всех страниц (`overview`, `getting-started`, `architecture/*`, `features/*`, `integrations/*`, `api-reference`, `adr/*`, `testing`, `troubleshooting`, `ai-usage`); каждый этап ROADMAP отражён; внутренние ссылки и TSDoc-ссылки валидны. (26.12.2026: вычитка и навигация выполнены, добавлены `ai-usage` и ADR-страницы разделов 5–6; 187 MDX- и 1025 TSDoc-ссылок проверены — битых нет.)
- [x] `adr/tech-decisions` (раздел 5, «Обоснование технических решений»): стек и причины выбора (Fumadocs, TanStack Router/Query, React latest, Tailwind CSS, UI SDK `vercel-labs/ui`, UI UX Pro Max, NestJS, TypeScript, Biome, Drizzle, Zod, PostgreSQL, pnpm workspace, Docker Compose); архитектурные решения (модульный монолит, multi-tenancy, транзакционный outbox, exclusion constraint, OTP-flow, headless-компоненты на UI SDK, дизайн-система из `design-system/hall-booking/MASTER.md`); ограничения текущей реализации (тестовый код `0000`, один рабочий интервал в день, тарифные интервалы в пределах дня, mock вместо amoCRM, только unit-тесты, beta-статус UI SDK и собственные обёртки в `components/ui`, дизайн-рекомендации носят advisory-характер и требуют ручной проверки, нет очереди/платежей/регулярных броней); возможности дальнейшего развития (модули CRM, расписание, клиентская база, финансовый учёт, аналитика, автоматизация; очереди, RLS, выделение сервисов). (26.12.2026, ответы пользователя — REVS №18.)
- [x] `adr/bukza-migration` (переход с Bukza без остановки процессов): инвентаризация 30 залов и расписаний, маппинг сущностей и тарифов, импорт залов/правил/будущих броней, параллельная работа и пилот на 1–2 залах, синхронизация на время пилота, редиректы публичных ссылок, интеграция с amoCRM и внешними системами через webhooks/API, критерии переключения, rollback-план, коммуникация с клиентами. (26.12.2026, ответы пользователя — REVS №18.)
- [x] `adr/commercial-estimate` (предварительная оценка сроков и ресурсов коммерческой версии модуля аренды): объём (роли, оплата/биллинг, уведомления, реальные SMS и amoCRM, регулярные брони, аналитика, мульти-локации, CI/E2E, мониторинг, аудит безопасности), команда по ролям, этапы и ориентировочные сроки, риски и допущения. (26.12.2026, ответы пользователя — REVS №18.)
- [x] `ai-usage` (Fumadocs) и `TIME_LOG.md`: какие ИИ-инструменты и для чего использовались (скиллы TanStack Router, React latest, UI SDK, UI UX Pro Max — подбор дизайн-системы и UX-ревизия; генерация кода, тесты, документация, ревью), что проверялось вручную, фактическое время по этапам (таблица) и итог. (26.12.2026: страница `ai-usage` добавлена, журналы обновлены; итог финализируется после ADR-разделов.)

### Приёмка

- [x] Чистый запуск: удалить контейнеры и тома → `docker compose up --build` → миграции и seed применяются автоматически → сквозной smoke-сценарий из этапа 10 проходит, web/docs/mock/api доступны по своим портам. (Проверено 26.12.2026: `docker compose down -v` → `up --build -d --wait`, все сервисы healthy, `api` сам применил миграции и seed; API smoke, webhook-доставки в mock-external, входящие статус/replay/конфликт/noop/отмена, `Origin`/`400`/`413`, web/docs в headless Chrome.)
- [x] `pnpm lint`, `pnpm typecheck`, `pnpm build`, `pnpm test` зелёные; unit-тесты логики бронирования, пересечений, доступности, стоимости, скидок, OTP и идемпотентности проходят. (26.12.2026: 298 тестов — 248 API, 36 contracts, 14 mock.)
- [x] Проверка правил: нет вложенных тернарных операторов (Biome), у новых и изменённых функций есть TSDoc с `{@link}` на существующие страницы доков, имена переменных доменные, каждый этап отражён в Fumadocs. (26.12.2026: `pnpm lint` зелёный; статическая сверка 187 MDX-ссылок и 1025 TSDoc-ссылок `@link` — битых нет.)
- [x] Раздел «Нереализованное / Backlog» актуализирован в README и доках. (README.md, `index.mdx#backlog`.)
- [x] Все чекбоксы этапов и шагов в `ROADMAP.md` отмечены `[x]`. (26.12.2026: этап 11 завершён.)

---

## Вне объёма прототипа (backlog)

По решению от 26.12.2026 не входят в прототип; перечислены в README и доках как нереализованный функционал с обоснованием приоритетов (`DESC.md`, раздел 7):

- Регулярные бронирования (3.6).
- Учёт статусов оплаты (3.6).
- Аналитика по выручке и загрузке залов (3.6).
- Управление несколькими локациями (3.6).
- Реальная интеграция с amoCRM (вместо неё — `apps/mock-external`).
- Реальный SMS-провайдер (используется тестовый код `0000`).
- Автоматические интеграционные и E2E-тесты, CI (GitHub Actions), публичный деплой.
- Дополнительные удобства: drag-and-drop в календаре, несколько рабочих интервалов в день, уведомления (email/push), i18n интерфейса, очереди сообщений (Redis/BullMQ) для воркера.
