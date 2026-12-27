# REVS — мини-чейнджлог правок сессии

Файл фиксирует **правки, уточнения и требования, которые пользователь озвучил в рамках текущей
сессии** (26.12.2026, работа над прототипом Hall Booking). Это не история продукта и не заменяет
`ROADMAP.md`: здесь только то, что пользователь попросил изменить/добавить по ходу сессии и как это
было выполнено.

- Сессия: 26.12.2026, начало работ — 08:47 UTC (11:47 МСК).
- Ведётся по ходу работы; каждая новая правка добавляется отдельной записью в конец раздела
  «Записи».
- Старые записи не удаляются. Если правка уточняет предыдущую, в новой записи указывается
  «уточняет запись №N».

## Правило ведения

1. Пользователь озвучил правку/уточнение/новое требование — добавить запись в конец файла (до или
   сразу после внесения изменений).
2. Формат записи: дата/время (UTC), формулировка правки, что сделано, где отражено (файлы, коммит).
3. В файл попадают только правки текущей сессии; требования из `DESC.md`, `ROADMAP.md` и
   документации сами по себе записями не являются.
4. Запись остаётся, даже если правка позже была пересмотрена — в новой записи делается ссылка
   «уточняет запись №N».

## Записи

### 1. Исходная постановка: сначала создать `ROADMAP.md` (26.12.2026, до 08:47 UTC)

- **Правка пользователя:** сначала создать `ROADMAP.md` с этапами из `DESC.md`; шаги и этапы
  отмечать по завершению. Первый этап — обязательно «Скиллы, правила и инициализация»:
  - скиллы: TanStack Router, React (latest);
  - правила: без вложенных тернарных операторов; документация Fumadocs (каждый этап в документации,
    функции аннотируются TSDoc со ссылкой на доку); тесты на логику бронирования и пересечений;
    понятные имена переменных вместо абстрактных;
  - часть стека: Fumadocs, TanStack Router, Query, NestJS, TypeScript, Biome, Drizzle, Zod,
    PostgreSQL, pnpm, pnpm workspace, Docker Compose.
    Плюс указание задать вопросы и только после этого переходить к подробному roadmap.
- **Что сделано:** прочитан `DESC.md`, заданы уточняющие вопросы, создан `ROADMAP.md` (11 этапов,
  матрица соответствия требованиям, DoD, backlog).
- **Где отражено:** `ROADMAP.md`.

### 2. Ответы на вопросы по объёму и составу roadmap (26.12.2026, до 08:47 UTC)

- **Правка пользователя (ответы на вопросы):**
  - объём — обязательные требования 3.1–3.5 + выбранные опции 3.6 + разделы 5–6;
  - из опций 3.6 — только «Промокоды и скидки» (остальные в backlog);
  - интеграции 3.5 демонстрировать отдельным mock-сервисом в репозитории;
  - авторизация — OTP-flow с тестовым кодом `0000`;
  - тесты — только unit-тесты доменной логики;
  - запуск — локально через Docker Compose (без публичного деплоя);
  - язык: русский UI и документация; фронтенд — Vite SPA + TanStack Router + Query, документация —
    отдельное приложение Fumadocs на Next.js.
- **Что сделано:** решения зафиксированы в разделе «Принятые решения по итогам обсуждения»,
  этапы и backlog приведены в соответствие.
- **Где отражено:** `ROADMAP.md` (принятые решения, этапы 7–9, backlog).

### 3. Добавить UI SDK (`vercel-labs/ui`) и использовать Tailwind (26.12.2026, ~08:50 UTC)

- **Правка пользователя:** «https://github.com/vercel-labs/ui добавляем + скилл. Используем
  tailwind.»
- **Что сделано:**
  - в стек и план добавлены Tailwind CSS и UI SDK (`@ui-sdk/core`, `@ui-sdk/react`) — headless-
    поведения для доступных компонентов;
  - добавлен скилл `ui-sdk` (установка `npx skills@latest add vercel-labs/ui --skill ui-sdk`);
  - базовые компоненты собираются в `apps/web/src/components/ui` на UI SDK + Tailwind, страницы
    используют только их; витрина — `/ui-kit`;
  - добавлен ADR-004 «Tailwind CSS, UI SDK и дизайн-система».
- **Где отражено:** `ROADMAP.md` (стек, принятые решения, DoD, этапы 1–11, ADR-004),
  `apps/docs/content/docs/adr/004-tailwind-and-ui-sdk.mdx`, `design-system/hall-booking/MASTER.md`.

### 4. Добавить UI UX Pro Max (26.12.2026, ~08:52 UTC)

- **Правка пользователя:** «Добавляем https://www.uupm.cc/».
- **Что сделано:**
  - добавлен скилл `ui-ux-pro-max` (`ui-ux-pro-max-cli`, https://www.uupm.cc/) — подбор стиля,
    палитры, типографики, UX-правил и пре-деливери чек-листа;
  - дизайн-система сохраняется в `design-system/hall-booking/MASTER.md` и переносится в Tailwind
    `@theme`; UX-ревизия по скиллу — в этапе 10;
  - при установке CLI ставит 6 дополнительных шаблонных скиллов — в проекте оставлен только
    `ui-ux-pro-max`.
- **Где отражено:** `ROADMAP.md`, `AGENTS.md`, `design-system/hall-booking/MASTER.md`,
  `apps/docs/content/docs/contributing.mdx`, ADR-004.

### 5. Ответы на вопросы перед реализацией этапа 1 (26.12.2026, ~08:46 UTC)

- **Правка пользователя (ответы на вопросы):**
  - скиллы ставить через CLI/реестры (`skills.sh`, `ui-ux-pro-max-cli`), источники и версии
    фиксировать в репозитории; если подходящего скилла нет — написать `SKILL.md` по официальной
    документации;
  - визуальная стилистика — на усмотрение `ui-ux-pro-max` (светлый минималистичный SaaS);
  - инициализировать git и делать коммит после каждого этапа;
  - дефолты бизнеса: Россия (+7, `Europe/Moscow`, рубли, 10:00–22:00, 1500 ₽/час);
  - HTTP-адаптер NestJS — Express.
- **Что сделано:** этап 1 реализован по этим решениям: 6 скиллов установлены через CLI и
  зафиксированы (`skills-lock.json`, `.agents/skills`, `.opencode/skills/ui-ux-pro-max`),
  дизайн-система сгенерирована (`minimalism & swiss style`, `MASTER.md`), `git init` + коммит этапа
  `fd21781`, NestJS 12 на Express, дефолты внесены в `AGENTS.md`/`contributing`.
- **Где отражено:** `AGENTS.md`, `ROADMAP.md` (этап 1 отмечен завершённым), `apps/docs`,
  `design-system/hall-booking/MASTER.md`, коммит `fd21781`.

### 6. `StandardSchemaValidationPipe` вместо самописного `ZodValidationPipe`; опираться на актуальную документацию (26.12.2026, ~09:05 UTC)

- **Правка пользователя:** «StandardSchemaValidationPipe поддерживает zod уже мы его планируем
  использовать? Больше ориентируйся на актуальную документацию, а не по памяти.»
- **Что сделано:**
  - проверены установленный `@nestjs/common` 12.7.6 (в нём есть
    `StandardSchemaValidationPipe`), официальная документация NestJS
    (https://docs.nestjs.com/application/validation и https://docs.nestjs.com/openapi/introduction)
    и Zod 4.6.7 (реализует Standard Schema и Standard JSON Schema);
  - этап 2 переписан: вместо собственного `ZodValidationPipe` — глобальный
    `StandardSchemaValidationPipe` с `exceptionFactory` под формат `{ code, message, details,
    requestId }`; схемы из `packages/contracts` передаются через `@Body({ schema })`,
    `@Query({ schema })`, `@Param({ schema })`; для `@Param`/`@Query` — `z.coerce.*`; для кастомных
    декораторов — `validateCustomDecorators: true`; входные DTO — `z.strictObject()`;
    `@nestjs/swagger` 12 сам конвертирует Zod-схемы через `~standard.jsonSchema`;
  - добавлено правило сверяться с актуальной документацией (NestJS, TanStack Router, UI SDK,
    Fumadocs и т. д.) при проектировании и реализации.
- **Где отражено:** `ROADMAP.md` (этап 2), `AGENTS.md`, `apps/docs/content/docs/contributing.mdx`,
  `apps/docs/content/docs/architecture/overview.mdx`, коммит `16fe885`.

### 7. Создать `REVS.md` — мини-чейнджлог правок сессии (26.12.2026, 09:07 UTC)

- **Правка пользователя:** «Создай файл REVS.md и записывай туда правки, которые я упоминаю, как
  мини чейнджлог, только в рамках сессии».
- **Что сделано:** создан этот файл с ретроспективными записями текущей сессии (№1–6) и правилом
  ведения; правило добавлено в `AGENTS.md` (карта репозитория и workflow этапа). Все последующие
  правки пользователя в рамках сессии фиксируются здесь отдельными записями.
- **Где отражено:** `REVS.md`, `AGENTS.md`.

### 8. Ответы на вопросы по этапу 2 и его реализация (26.12.2026, 09:15–09:27 UTC)

- **Правка пользователя:** «Отлично. Задавай вопросы по след фазе и реализуй». Ответы на вопросы:
  - схема БД в этапе 2 — **все 15 таблиц сразу**, миграции и seed с тарифами и промокодом;
  - библиотека таймзон — **Luxon**;
  - tenant-scope и guard'ы — **заготовки + repo-скоупинг**, полноценные guard'ы в этапе 3;
  - неизвестные поля во входных DTO — **`z.object()` вырезает лишние ключи** (уточняет запись №6:
    ранее в ROADMAP было предложено `z.strictObject()` — политика изменена по решению пользователя);
  - OpenAPI — **JSON `/api/openapi.json` + Swagger UI `/api/docs`** в не-production (дополнительно
    YAML `/api/openapi.yaml`);
  - seed — **полный демо-набор**: владелец `+7 900 000-00-01`, «Demo Studio» (`demo-studio`,
    `Europe/Moscow`), 3 зала (40/25/15 мест), расписание 10:00–22:00 ежедневно, базовые тарифы
    1500/1200/900 ₽/час, промокод `DEMO10` (−10%, лимит 100), идемпотентный.
- **Что сделано:**
  - `packages/contracts`: полный набор Zod-схем (11 файлов) + 16 unit-тестов; политика `z.object()` (strip)
    зафиксирована в ROADMAP/AGENTS/contributing/api-reference;
  - Drizzle: 15 таблиц, миграции `0001_core_schema.sql` и `0002_bookings_no_overlap.sql`
    (exclusion-ограничение `bookings_hall_no_overlap`), идемпотентный seed;
  - API: `StandardSchemaValidationPipe` + `exceptionFactory`, `DomainError`/`HTTP_STATUS_BY_ERROR_CODE`,
    `ApiExceptionFilter`, `requestContextMiddleware` (X-Request-Id + JSON access-log), `setupOpenApi`
    (+ флаг `OPENAPI_ENABLED`, т. к. в Compose `NODE_ENV=production`), модуль времени на Luxon,
    tenant-scope помощники (`RequestActor`, `TenantScope`, `assertResourceInTenant`,
    `TenantScopedRepository`), `BusinessesRepository`/`BusinessesModule`; 30 тестов API;
  - документация Fumadocs: `architecture/overview` (переписан), `architecture/domain-model`,
    `architecture/multi-tenancy`, `api-reference`, `adr/001-modular-monolith-and-tenancy`,
    `adr/002-time-handling`, обновления `getting-started`, `contributing`, `index`, заглушки `features/*`
    и `integrations/*`;
  - проверки: lint/typecheck/test/build, Docker Compose (`/api/docs`, `/api/openapi.json`,
    `/api/openapi.yaml`, `X-Request-Id`, JSON-логи), миграции и seed на чистой БД, SQL-проверка
    exclusion-ограничения и CHECK сумм.
- **Где отражено:** `ROADMAP.md` (этап 2 отмечен завершённым), `packages/contracts`, `apps/api`,
  `apps/docs`, `AGENTS.md`, `TIME_LOG.md`, `AI_USAGE.md`, коммит
  `feat(stage-2): domain model, contracts and API foundation` (`c918a91`).

### 9. Ответы на вопросы по этапу 3 и его реализация (26.12.2026, 09:33–09:46 UTC)

- **Правка пользователя:** «Задавай вопросы и переходи к след этапу». Ответы на вопросы:
  - JWT-сессии — **`@nestjs/jwt` 12.0.6** (jsonwebtoken 9), HS256, payload `{ sub, phone }`, срок 30 дней;
  - guard'ы — **глобальный `AuthGuard` через `APP_GUARD`** + декоратор `@Public()` для открытых маршрутов
    (`GET /api/health`, `otp/request`, `otp/verify`, `logout`); `BusinessMemberGuard` — явно на маршрутах с
    `:businessId` (подключается в этапе 4);
  - телефон — **нормализуется на сервере**: `normalizePhoneInput` и `phoneInputSchema` в
    `@booking/contracts` (используются в `requestOtpSchema`/`verifyOtpSchema`); в сущностях остаётся
    строгий `phoneSchema`;
  - после входа — **безопасный `redirect` из query приоритетнее для всех**, иначе членства → `/admin`,
    нет → `/onboarding`.
- **Что сделано:**
  - backend: OTP-домен (`apps/api/src/modules/auth/domain/otp.ts`: `salt:sha256` + `timingSafeEqual`,
    TTL 5 мин, cooldown 60 с, 5 попыток, одноразовое потребление challenge), `OtpRepository`,
    `UsersRepository` (`findOrCreateByPhone`), `SessionService` (`@nestjs/jwt`, cookie `session`:
    `HttpOnly`, `SameSite=Lax`, `Max-Age=2592000`, `Secure` по `COOKIE_SECURE`/`NODE_ENV`),
    `AuthService`, `AuthController` (`POST /api/auth/otp/request`, `/otp/verify`, `/logout`,
    `GET /api/auth/me`), `AuthGuard` (`APP_GUARD`) + `@Public()`, `BusinessMemberGuard`, `@CurrentUser()`,
    `parseCookieHeader`, env `SESSION_SECRET` (≥32 символов) и `COOKIE_SECURE`, `@Public()` на health;
  - frontend: `apiFetch`/`ApiRequestError`, `features/auth/*` (`session.ts` — `sessionQueryOptions`,
    `useSession`, `useRequestOtp`, `useVerifyOtp`, `useLogout`; маска телефона; `resolvePostLoginPath` /
    `isSafeRedirectPath`; русские сообщения ошибок; `UserMenu`), `OtpInput` на UI SDK OTP Input (+ демо на
    `/ui-kit`), `ShellLayout`, маршруты `/login`, `/admin` (+ индекс), `/account` (+ индекс),
    `/onboarding`, `beforeLoad`-guard'ы, `RouterContext` с общим `appQueryClient`;
  - тесты: 30 новых (итого 60 в API) + 18 в contracts: OTP-домен, cookie, guard'ы, HTTP-поток
    `auth.controller.spec.ts` (Nest testing + supertest), нормализация телефона;
  - документация: полная страница `features/auth` (поток, `#phone`, `#limits`, `#errors`, `#session`,
    `#guards`, `#public-routes`, `#frontend`), обновления `api-reference`, `getting-started`,
    `contributing`, `index`, `AGENTS.md`;
  - проверки: lint/typecheck/test/build, Docker Compose (curl-поток с cookie, OpenAPI с `/api/auth/*`),
    браузерный вход через headless Chrome + CDP (гость → `/login?redirect=/admin`, новый номер →
    `/onboarding`, владелец из seed → `/admin` с «Demo Studio», выход → `/login`).
- **Где отражено:** `ROADMAP.md` (этап 3 отмечен завершённым), `packages/contracts`, `apps/api`,
  `apps/web`, `apps/docs`, `AGENTS.md`, `TIME_LOG.md`, `AI_USAGE.md`, коммит
  `feat(stage-3): phone OTP auth, sessions and login UI` (`00a417b`).

### 10. Ответы на вопросы по этапу 4 и его реализация (26.12.2026, 09:48–10:07 UTC)

- **Правка пользователя:** «Задавай вопросы и реализуй след этап». Ответы на вопросы:
  - онбординг — **бизнес создаётся на шаге 1**: «Далее» на шаге «Название и slug» сразу вызывает
    `POST /api/businesses` (`409 BUSINESS_SLUG_TAKEN` показывается у поля slug); зал с базовым
    тарифом и расписание создаются на финальном шаге; при прерывании пустой бизнес остаётся в
    админке, зал можно добавить позже;
  - роли — **настройки бизнеса (название, slug, таймзона) меняет только `owner`** (`PATCH
    /api/businesses/:businessId` → `403 FORBIDDEN` для `admin`); залы и расписание доступны обоим
    участникам;
  - уникальность имени зала — **без учёта регистра**: проверка `lower(name)` в сервисе +
    функциональный unique-индекс `halls_business_lower_name_unique` миграцией
    `0003_hall_name_ci_unique.sql`, ошибка `HALL_NAME_TAKEN`;
  - несколько бизнесов — **можно**: `/onboarding` доступен всегда, в админке «Добавить бизнес» и
    переключатель бизнесов при более чем одном членстве.
- **Что сделано:**
  - контракты: `packages/contracts/src/slug.ts` (транслитерация, нормализация, генерация slug,
    reserved-слова, `businessSlugSchema`), `memberBusinessSchema`/`myBusinessesResponseSchema`,
    схемы `slug-available`, `createDefaultHallSchedule()`;
  - backend: миграция 0003 и unique `lower(name)`; `BusinessesRepository` + `BusinessesService` +
    `BusinessesController` (`POST /api/businesses` с транзакцией бизнес + `owner`, `GET /mine`,
    `GET /slug-available`, `GET/PATCH /:businessId`), `BusinessOwnerGuard`, `TenantScope.role`,
    `CurrentTenant()`, `AuthModule` `@Global()`; `HallsRepository` + `HallsService` +
    `HallsController` (CRUD залов, `DELETE` = деактивация, создание зала с дефолтным расписанием и
    fallback-правилом тарифа, `GET/PUT` расписания); доменные pure-функции расписания на Luxon
    (`getWorkingIntervalsForDate`, `isIntervalWithinWorkingHours`, `getScheduleValidationIssues`,
    `assertValidHallSchedule`); `isUniqueViolation`;
  - frontend: `features/businesses/*` (хуки и ключи TanStack Query, `BusinessSwitcher`,
    `CopyButton`, сообщения ошибок, генерация/валидация slug, таймзоны), `features/halls/*`
    (`ScheduleEditor`, `HallFormDialog`, `queries.ts`, время и ошибки), `lib/money.ts`,
    `ShellNavLink`/`ShellNavStub`; визард `/onboarding` (5 шагов, прогресс, дефолты, проверка
    доступности slug, частичный повтор сохранения зала/расписания); маршруты
    `/admin/$businessId/{halls,halls/$hallId/schedule,halls/$hallId/pricing,calendar,settings}`,
    обновлённые `/admin` и `/admin/$businessId`;
  - тесты: 43 новых в API (итого 103) + 6 в contracts (итого 24): расписание (границы, закрытый
    день, дни недели, таймзоны, полночь), slug, `BusinessOwnerGuard`, HTTP-спеки
    `businesses.controller.spec.ts` и `halls.controller.spec.ts`, `postgres-error.spec.ts`;
  - документация: `features/onboarding` (новая), `features/businesses-and-halls` и
    `features/schedule` (наполнены), обновления `api-reference`, `features/index`, `index`,
    `contributing`, `features/auth`, `architecture/*`, `adr/001`, `AGENTS.md`;
  - проверки: lint/typecheck/test/build, Docker Compose (curl + SQL по миграции 0003, транзакциям и
    изоляции), headless Chrome + CDP (онбординг → календарь → залы → расписание → настройки →
    переключатель бизнесов, роль администратора).
- **Где отражено:** `ROADMAP.md` (этап 4 отмечен завершённым, добавлено уточнение этапа 4 в
  «Принятые решения»), `packages/contracts`, `apps/api`, `apps/web`, `apps/docs`, `AGENTS.md`,
  `TIME_LOG.md`, `AI_USAGE.md`, коммит `feat(stage-4): businesses, halls, schedules and onboarding`
  (`85aeff5`).

### 11. Ответы на вопросы по этапу 5 и его реализация (26.12.2026, 10:08–10:28 UTC)

- **Правка пользователя:** «Хорошо. Задавай вопросы и переходи к реализации след этапа». Ответы на
  вопросы:
  - fallback-правило — **редактировать можно целиком, удалять нельзя** (`DELETE` →
    `409 PRICING_RULE_CONFLICT`); для стабильной идентификации добавлены `is_fallback` и частичный
    unique-индекс `pricing_rules_hall_fallback_unique` (миграция 0004);
  - округление — **точный итог + остаток в последний сегмент**: `baseAmount = roundHalfUp(Σ
    pricePerHour × minutes / 60)`, сегменты округляются half-up, копеечный остаток распределяется с
    конца без отрицательных сумм, `Σ segments[].amount === baseAmount`;
  - права — **правила тарифов меняют `owner` и `admin`**; публичный quote без авторизации доступен
    только для активного зала бизнеса по slug (`404 BUSINESS_NOT_FOUND` / `HALL_NOT_FOUND`),
    админский quote — для любого зала своего бизнеса, включая неактивный;
  - **ставка `0 ₽/час` разрешена** (`minorUnitsSchema` в create/update-схемах, `allowZero` в
    `parseRublesToKopecks`);
  - **quote сразу проверяет длительность и расписание**: `30–1440` минут
    (`BOOKING_DURATION_OUT_OF_RANGE`), рабочие часы зала (`BOOKING_OUTSIDE_WORKING_HOURS`),
    кратность границ минуте (`INVALID_TIME_RANGE`), покрытие (`PRICING_RULE_MISSING`).
- **Что сделано:**
  - контракты: `pricePerHour ≥ 0`, поле `isFallback` в `pricingRuleSchema`,
    `getUncoveredPricingIntervals` и `PricingRuleWindow`;
  - backend: миграция 0004 (`is_fallback`, backfill, частичный unique-индекс), seed и
    `HallsRepository` создают fallback с `isFallback: true`; модуль `pricing` — доменные
    `rules.ts` (валидация, конфликты) и `quote.ts` (`validateQuoteInterval`, `roundHalfUpDivide`,
    `calculateQuote`, выбор правила по специфичности, разбиение по дням и окнам, перенос остатка),
    `PricingRulesRepository`, `PricingService`, `PricingController` (CRUD правил + админский quote),
    `PublicPricingController` (`@Public()` публичный quote), `PricingModule`;
  - frontend: `features/pricing/*` (TanStack Query ключи/мутации/инвалидация, `PricingRuleDialog`,
    `PricingCalculator`, сообщения ошибок, форматирование), полноценная страница
    `/admin/$businessId/halls/$hallId/pricing` (список правил, предупреждение о непокрытых
    интервалах, калькулятор с разбивкой по сегментам), Luxon в `apps/web` (`lib/business-time.ts`),
    `parseRublesToKopecks` с `allowZero`, футер «Этап 5 из 11»;
  - тесты: 25 новых в API (итого 128) + 5 в contracts (итого 29): движок расчёта, валидация и
    конфликты правил, HTTP-сценарии CRUD/quote/fallback/публичного quote, контрактные хелперы;
  - документация: полная страница `features/pricing` (модель, fallback, конфликты, покрытие,
    алгоритм, округление, примеры, API, ошибки, frontend), обновления `api-reference`, `index`,
    `features/index`, `contributing`, `architecture/domain-model`, `features/businesses-and-halls`,
    `features/onboarding`, `AGENTS.md`;
  - проверки: lint/typecheck/test/build, Docker Compose (миграция 0004, SQL, curl-котировки и
    ошибки), headless Chrome + CDP (тарифы, диалог, конфликт, калькулятор, предупреждение о
    покрытии, редактирование fallback, удаление правила).
- **Где отражено:** `ROADMAP.md` (этап 5 отмечен завершённым, добавлено уточнение этапа 5 в
  «Принятые решения»), `packages/contracts`, `apps/api`, `apps/web`, `apps/docs`, `AGENTS.md`,
  `TIME_LOG.md`, `AI_USAGE.md`, коммит `feat(stage-5): pricing rules and quote calculation`
  (`7daefc9`).

### 12. Ответы на вопросы по этапу 6 и его реализация (26.12.2026, 10:29–10:44 UTC)

- **Правка пользователя:** «Задавай вопросы по след части и реализуй». Ответы на вопросы:
  - статусы — **только create / перенос / отмена** по ROADMAP; переходы `confirmed → completed |
    cancelled | no_show` и терминальность реализованы доменными функциями и покрыты unit-тестами,
    но API и UI этапа 6 не выставляют `completed`/`no_show`;
  - раскладка календаря — **сначала проверить библиотеки**: UI SDK `Calendar` (месячная сетка) и
    `Timeline` (лента событий) не подходят; Schedule-X resource view и FullCalendar
    `resource-timegrid` — платные premium-модули; `react-big-calendar` не поддерживает колонки
    залов. Подходящей бесплатной библиотеки нет, поэтому выбран **первый вариант своей сетки**:
    день — колонки активных залов, неделя — 7 колонок дней × подколонки залов на общей оси
    30 минут с горизонтальным скроллом;
  - в сетке — **только `confirmed`-брони** (API отдаёт все статусы; отменённая бронь исчезает и
    слот освобождается);
  - `promoCode` — **игнорируется до этапа 8** (`discountAmount = 0`, `promoCodeId = null`);
  - ось времени — **динамический рабочий диапазон** (минимум открытия … максимум закрытия
    отображаемых залов/дней, округление до 30 минут; fallback `10:00–22:00`).
- **Что сделано:**
  - контракты: `bookingsListQuerySchema`/`BookingsListQuery`;
  - backend: доменные `bookings/domain/*` (`interval.ts` — общий `validateBookingInterval` с
    алиасом `validateQuoteInterval` в pricing, `status.ts`, `conflicts.ts`, `availability.ts`),
    `isExclusionViolation`, `BookingsRepository`, `BookingsService`, `BookingsController`
    (`GET/POST /bookings`, `PATCH /bookings/:bookingId`, `POST /bookings/:bookingId/cancel`,
    `GET /availability`), `BookingsModule`, экспорт `PricingService`; бронь создаётся/переносится с
    ценой из quote, `booking_events` пишутся в тех же транзакциях, `bookings_hall_no_overlap`
    маппится в `409 BOOKING_SLOT_TAKEN`;
  - frontend: `features/bookings/*` (`queries.ts` с фоновым обновлением и инвалидацией при 409,
    `booking-error-messages.ts`, `booking-format.ts`, `BookingFormDialog`, `BookingCancelDialog`,
    `AdminCalendarPage` — день/неделя, навигация, динамическая ось, слоты из availability, блоки
    confirmed, линия текущего времени, поповер на UI SDK `Popover` с `anchor`, адаптивность),
    маршрут `/admin/$businessId/calendar` вместо заглушки, `lib/business-time.ts` (Luxon-хелперы),
    обновлённые тексты онбординга, `/ui-kit` и футер «Этап 6 из 11»;
  - тесты: 34 новых (21 доменных, 3 репозитория, 7 HTTP, 3 в `postgres-error`/контрактах); итого
    160 API + 31 contracts + 3 mock;
  - документация: `features/booking-rules` (модель, лимиты, пересечения, статусы, создание,
    перенос, отмена, события, доступность, API, ошибки), новая `features/admin-calendar`
    (выбор подхода и библиотек, навигация, сетка, карточка, диалоги, queries), обновления
    `api-reference`, `features/index`, `meta.json`, `index`, `contributing`,
    `architecture/domain-model`, `features/onboarding`, `features/schedule`, `features/pricing`,
    `features/businesses-and-halls`, `AGENTS.md`;
  - проверки: lint/typecheck/test/build, Docker Compose (curl-сценарий всех кодов и пересчёта цены,
    SQL-проверка exclusion-ограничения), headless Chrome + CDP (календарь: слот → бронь → поповер →
    перенос → 409 → отмена → неделя → мобильная ширина).
- **Где отражено:** `ROADMAP.md` (этап 6 отмечен завершённым, добавлено уточнение этапа 6 в
  «Принятые решения»), `packages/contracts`, `apps/api`, `apps/web`, `apps/docs`, `AGENTS.md`,
  `TIME_LOG.md`, `AI_USAGE.md`, коммит `feat(stage-6): admin bookings and calendar`
  (`fc0de06`).

### 13. Ответы на вопросы по этапу 7 и его реализация (26.12.2026, 10:46–11:02 UTC)

- **Правка пользователя:** «отлично. задавай вопросы и переходи к реализации». Ответы на вопросы:
  - **админские брони связываются с пользователем по телефону**: при создании админской брони
    ищем пользователя по нормализованному `clientPhone`; если найден — заполняем `client_user_id`,
    и бронь появляется в `/account/bookings` клиента (он может отменить её до начала), статусы у
    админа и клиента общие;
  - **фильтры `/api/me/bookings`**: `upcoming` = `confirmed` и `endsAt > now` (сортировка по
    `startsAt` asc); `past` = `endsAt <= now` и не `cancelled` (desc); `cancelled` = `status =
    cancelled` (desc); без параметра — `upcoming`;
  - **клиентская отмена**: чужая/невалидная бронь → `404 BOOKING_NOT_FOUND`; не `confirmed` или
    уже началась (`now >= startsAt`) → `409 INVALID_STATUS_TRANSITION`; новые коды ошибок не
    добавляются;
  - **публичный `GET /api/public/businesses/:slug`** отдаёт `{ name, slug, timezone, halls: [{ id,
    name, description, capacity, baseHourlyRate, schedule }] }` только активных залов — базовая
    ставка fallback-правила включена (подпись «от X ₽/час»), без телефонов владельца, тарифных
    правил и внутренних id;
  - **оформление на `/book/$slug`**: выбор зала/даты/слота/длительности и публичный quote — на
    странице; кнопка «Оформить бронь» открывает диалог UI SDK с шагами «имя и телефон → инлайн
    OTP (если не авторизован) → подтверждение с итоговой ценой»; после успеха диалог закрывается,
    на странице — экран успеха с деталями и ссылкой в `/account/bookings`.
- **Что сделано:**
  - контракты: `publicBusinessSchema`/`publicHallDetailsSchema`, `clientBookingSchema`,
    `myBookingsQuerySchema`, `myBookingsFilterSchema`;
  - backend: `BookingsService` (`getPublicBusiness`, `getPublicAvailability`, `createPublicBooking`,
    `listMyBookings`, `getMyBooking`, `cancelMyBooking`, общий расчёт доступности, привязка
    админской брони по телефону), `BookingsRepository` (`listByClientUserId`,
    `findClientBookingById`, `findOwnedBookingById`), `PricingRulesRepository.listFallbackByBusiness`,
    доменные `client-rules.ts` (`decideClientCancellation`, `assertClientCanCancelBooking`,
    `matchesClientBookingFilter`, `sortClientBookings`), `PublicBookingsController`,
    `MeBookingsController`, экспорт `UsersRepository`/`PricingRulesRepository`;
  - frontend: `features/public-booking/*` (queries, `PublicBookingPage`, `PublicBookingCheckoutDialog`,
    маршрут `/book/$slug` с 404-компонентом), `features/client-account/*` (queries,
    `ClientBookingsPage`, `ClientCancelBookingDialog`), маршрут `/account/bookings`, редирект
    `/account` → `/account/bookings`, обновлённая навигация, кликабельные публичные ссылки в
    настройках/шапке бизнеса/онбординге, футер «Этап 7 из 11»;
  - тесты: 13 новых в API (итого 173) + 3 в contracts (итого 34): правила клиентской отмены,
    фильтры и сортировка, публичные эндпоинты, `/api/me/bookings`, привязка по телефону;
  - документация: полные `features/public-booking` и `features/client-account`, обновления
    `api-reference` (`#client`), `features/index`, `meta.json`, `index`, `contributing`,
    `features/booking-rules`, `features/onboarding`, `features/businesses-and-halls`, `AGENTS.md`;
  - проверки: lint/typecheck/test/build, Docker Compose (curl-сценарий публичной брони, привязки
    админской брони, отмены, событий и доступности, SQL), headless Chrome + CDP (404, публичная
    страница с инлайн OTP, экран успеха, личный кабинет, отмена, фильтры, авторизованный checkout
    без OTP).
- **Где отражено:** `ROADMAP.md` (этап 7 отмечен завершённым, добавлено уточнение этапа 7 в
  «Принятые решения»), `packages/contracts`, `apps/api`, `apps/web`, `apps/docs`, `AGENTS.md`,
  `TIME_LOG.md`, `AI_USAGE.md`, коммит `feat(stage-7): public booking page and client account`
  (`572f94b`).

### 14. Ответы на вопросы по этапу 8 и его реализация (26.12.2026, 11:04–11:32 UTC)

- **Правка пользователя:** «Задай вопросы по след этапу и реализуй». Ответы на вопросы (все предложенные
  варианты приняты):
  - **`DELETE /api/businesses/:businessId/promo-codes/:promoCodeId` — мягкая деактивация**
    (`is_active = false`): строка, история `promo_redemptions` и `promo_code_id` броней сохраняются;
    код перестаёт применяться к новым броням и возвращается через `PATCH { isActive: true }`;
  - **права:** управлять промокодами могут и `owner`, и `admin` (как залы, расписание и тарифы);
  - **ошибки в quote:** админский и публичный quote с неприменимым кодом отвечает `422` конкретным
    кодом `PROMO_CODE_*` (`PROMO_CODE_NOT_FOUND`, `PROMO_CODE_INACTIVE`, `PROMO_CODE_EXPIRED`,
    `PROMO_CODE_LIMIT_REACHED`, `PROMO_CODE_MIN_AMOUNT`);
  - **дубликат кода:** новый код ошибки `PROMO_CODE_TAKEN` (`409 Conflict`) по аналогии с
    `HALL_NAME_TAKEN` / `BUSINESS_SLUG_TAKEN`;
  - **перенос брони с промокодом:** пересчёт скидки тем же кодом (`percent` — half-up от новой
    базы, `fixed` — `min(value, база)`) без перепроверки срока, лимита, активности и
    `minBookingAmount`; `promo_redemptions.discount_amount` обновляется;
  - **промокод при переносе в UI:** код закреплён и показывается в диалоге только для чтения,
    скидка пересчитывается в превью.
- **Что сделано:**
  - контракты/ошибки: `PROMO_CODE_TAKEN` в `ERROR_CODES` (`409`);
  - backend: модуль `promo-codes` (`domain/promo.ts`, `promo-codes.repository.ts`,
    `promo-codes.service.ts`, `promo-codes.controller.ts`, `promo-codes.module.ts`), интеграция в
    `PricingService` (`promoCode` в админском/публичном quote, `quoteForReschedule`),
    `BookingsService` (скидка при создании, перенос с закреплённым кодом, `quoteRescheduleBooking`),
    `BookingsController` (`POST /api/businesses/:businessId/bookings/:bookingId/quote`),
    `BookingsRepository` (атомарное списание `used_count` + `promo_redemptions` в транзакции брони,
    обновление `discount_amount` при переносе, `released_at` и `greatest(used_count − 1, 0)` при
    отмене), новые поля в payload `booking_events`;
  - frontend: `features/promo-codes/*` и маршрут `/admin/$businessId/promo-codes` с пунктом
    навигации «Промокоды» (список, создание/редактирование, копирование кода, деактивация/активация),
    `PromoCodeField` + `useAppliedPromoCode` в публичной странице, диалоге создания брони и
    калькуляторе стоимости, `useRescheduleQuote` и read-only код в диалоге переноса, разбивка
    «База / Скидка / Итого» в котировке, чекауте, экране успеха, поповере и блоке календаря,
    `/account/bookings`; обёртка `FieldError` теперь показывает серверные ошибки (`match={true}`),
    футер «Этап 8 из 11»;
  - тесты: 13 domain + 5 HTTP CRUD промокодов, +2 quote, +3 админские брони, +2 публичные/клиентские
    (итого 198 API + 34 contracts + 3 mock = 235);
  - документация: полная `features/promo-codes`, обновления `api-reference`, `features/pricing`,
    `features/booking-rules`, `features/public-booking`, `features/client-account`,
    `features/admin-calendar`, `features/index`, `index`, `contributing`,
    `architecture/overview`, `AGENTS.md`;
  - проверки: lint/typecheck/test/build, Docker Compose (curl-сценарий CRUD, quote, создания,
    лимита, отмены, переноса, просроченного кода, событий, SQL), headless Chrome + CDP (страница
    промокодов, календарь, публичная страница, кабинет, калькулятор).
- **Где отражено:** `ROADMAP.md` (этап 8 отмечен завершённым, добавлено уточнение этапа 8 в
  «Принятые решения»), `packages/contracts`, `apps/api`, `apps/web`, `apps/docs`, `AGENTS.md`,
  `TIME_LOG.md`, `AI_USAGE.md`, коммит `feat(stage-8): promo codes and discounts`
  (`c4f41ce`).

### 15. Ответы на вопросы по этапу 9 и его реализация (26.12.2026, 11:33–11:56 UTC)

- **Правка пользователя:** «Задавай вопросы и переходи к след фазе». Ответы на вопросы (все предложенные
  варианты приняты):
  - **`DELETE /api/businesses/:businessId/webhook-endpoints/:endpointId` — мягкая деактивация**
    (`is_active = false`, идемпотентно): endpoint и журнал доставок сохраняются, вернуть можно через
    `PATCH { isActive: true }`; pending-доставки деактивированного endpoint'а помечаются `failed`
    воркером;
  - **права:** webhook-endpoints, журналом доставок и API-ключами управляют и `owner`, и `admin`;
  - **событие при внешней смене статуса:** `PATCH /api/integrations/v1/bookings/:bookingId/status`
    (`completed`/`no_show`) публикует `booking.updated` в outbox; внешняя отмена —
    `booking.cancelled`;
  - **ручной retry доставки:** только для `failed`; `status = pending`, `attempts = 0`,
    `next_attempt_at = now()` (новый цикл до 6 попыток); для `delivered`/`pending` → `409 CONFLICT`;
  - **seed Demo Studio:** добавлены демо webhook-endpoint `http://mock-external:3003/webhooks/booking`
    (все 3 события, фиксированный секрет `whsec_demo_integration_secret_0001`) и демо API-ключ
    `hb_live_demo_integration_key_0001` (в БД только SHA-256 хеш);
  - **невалидная подпись в mock-external:** доставка попадает в журнал со статусом `invalid` и не
    обрабатывается (ответ 200), а не отклоняется 401;
  - **хранилище mock-external:** in-memory (настройки, журнал, брони и действия сбрасываются при
    рестарте контейнера).
- **Что сделано:**
  - контракты: `webhookDeliveriesQuerySchema`, `idempotencyKeySchema` (+2 теста контрактов);
  - env: `WEBHOOK_WORKER_ENABLED/INTERVAL_MS/TIMEOUT_MS/BATCH_SIZE`, `.env.example`, compose-env для
    mock-external (`WEBHOOK_SECRET`, `DEFAULT_API_KEY`);
  - backend: модуль `integrations` (домен подписи/ретраев/конвертов/правил входящего API/секретов,
    `webhook-outbox.ts`, репозитории endpoint'ов, доставок, API-ключей и входящих мутаций, сервисы и
    контроллеры админского API и входящего API, `ApiKeyGuard`, `WebhookDeliverySender`,
    `WebhookDeliveryWorker`, `IntegrationsModule`); outbox-запись в `BookingsRepository`
    (`created`/`updated`/`cancelled`) и в `IncomingIntegrationsRepository`; `mapBookingRow` вынесен в
    `bookings/booking.mapper.ts`; seed с демо-endpoint'ом и демо-ключом;
  - mock-external: `POST /webhooks/booking` (rawBody, HMAC-подпись, дедупликация по `X-Webhook-Id`,
    `valid`/`invalid`/`unverified`, журнал и попытки), in-memory store, `IncomingClientService`
    (`X-Api-Key`, `Idempotency-Key`, разбор `Idempotency-Replayed`), серверный русский UI с
    настройками подключения, журналом, карточками броней, действиями «Завершить (completed)»,
    «Неявка (no_show)», «Отменить из внешней системы», кнопками повтора с тем же/новым ключом и
    журналом ответов API;
  - web: `/admin/$businessId/integrations` (Tabs «Webhooks»/«API-ключи», CRUD endpoint'ов с
    одноразовым секретом и ротацией, фильтры и таблица доставок, диалог payload, повтор failed,
    создание/отзыв API-ключей с одноразовым секретом, подсказка про mock-external), пункт навигации
    «Интеграции», футер «Этап 9 из 11»;
  - тесты: 17 новых API (domain + HTTP-спеки), +2 contracts, +11 mock-external (итого 220 API + 36
    contracts + 14 mock = 270);
  - документация: полные `integrations/outgoing-webhooks`, `integrations/incoming-api`,
    `integrations/mock-external`, `integrations/index`, ADR-003 `adr/003-transactional-outbox`,
    обновления `api-reference`, `getting-started`, `index`, `features/index`, `contributing`,
    `architecture/overview`, `AGENTS.md`;
  - проверки: lint/typecheck/test/build, Docker Compose (curl + SQL: доставка воркером, ретраи,
    dead letter, ручной retry, входящий API, replay/conflict/noop, отмена, мок-UI и инбокс), headless
    Chrome + CDP (страница интеграций, диалоги секретов и payload, фильтры, retry, API-ключи,
    mock-external UI с действиями и повторами).
- **Где отражено:** `ROADMAP.md` (этап 9 отмечен завершённым, добавлено уточнение этапа 9 в
  «Принятые решения»), `packages/contracts`, `apps/api`, `apps/mock-external`, `apps/web`, `apps/docs`,
  `AGENTS.md`, `TIME_LOG.md`, `AI_USAGE.md`, коммит `feat(stage-9): integrations, webhooks and mock external`
  (`f95e3c8`).

### 16. Переход к этапу 10 — надёжность, безопасность и UX-полировка (26.12.2026, 12:04–12:20 UTC)

- **Правка пользователя:** «Ознакомься с .md файлами проекта. и перейди к этапу 10 roadmap».
- **Что сделано (решения этапа 10 зафиксированы в «Принятых решениях» `ROADMAP.md`):**
  - безопасность: глобальные `RequestOriginGuard` (`Origin`/`Referer`/`Sec-Fetch-Site`, `403 FORBIDDEN`),
    `RateLimitGuard` + in-memory sliding-window (`otp-request` 10/15 мин на IP, `otp-verify` 20/15 мин
    на IP, `incoming-api` 60/мин на SHA-256 `X-Api-Key` или IP, `429 TOO_MANY_REQUESTS` +
    `Retry-After`), `helmet` с CSP без `upgrade-insecure-requests`, CORS только для `WEB_ORIGIN`,
    лимит тела `API_BODY_LIMIT_BYTES` (100 КиБ) и новый код `PAYLOAD_TOO_LARGE` (413), санитизация
    `400/413/415`, `trust proxy` только для локальных/приватных прокси, аудит tenant isolation и
    таблица негативных проверок в доках;
  - надёжность: таймаут пула PostgreSQL `DATABASE_CONNECTION_TIMEOUT_MS` и `pool.on('error')`,
    graceful shutdown воркера с ожиданием текущего тика, `rescheduleWithEvent` с блокировкой строки
    `FOR UPDATE` и проверкой `status = 'confirmed'`, маппинг гонки уникального кода промокода в
    `409 PROMO_CODE_TAKEN`, тесты sender/worker/filter/health/repository/guard; проверки миграций с
    нуля, идемпотентности seed, планов запросов, гонок и недоступности Postgres/mock-external;
  - UX: ревизия по `ui-ux-pro-max` (домены `ux`, `style`, `typography`, `chart`, стек `html-tailwind`
    и чек-лист `MASTER.md`), перевод видимых англицизмов на русский, контраст токенов (ошибки/
    бейджи/hover ≥ 4.5:1), `Skeleton` + скелетоны страниц, `EmptyState`, `Alert`, обёртки `Textarea`
    и `Checkbox` на UI SDK, `RootErrorPage` (`errorComponent`), `defaultPendingComponent`, мобильные
    touch-targets 44px, прокрутка длинных диалогов, aria-label слотов календаря, витрина новых
    компонентов на `/ui-kit`; отклонения от `MASTER.md` обоснованы в `contributing#ux-audit`;
  - документация: Fumadocs `architecture/security`, `architecture/reliability`, `testing`,
    `troubleshooting`; обновлены `index`, `getting-started`, `api-reference`, `contributing`,
    `architecture/overview`, `features/auth`, `integrations/incoming-api`, `AGENTS.md`.
- **Проверено:** `pnpm lint`, `pnpm typecheck`, `pnpm test` (248 API + 36 contracts + 14 mock = 298),
  `pnpm build`; `docker compose up --build`; чистый запуск после `down -v` (15 таблиц, 5 миграций,
  seed идемпотентен); сквозной smoke-сценарий, гонки, `curl`-проверки безопасности, headless Chrome
  (1440px/375px, без горизонтального скролла и JS-ошибок), недоступность Postgres (503 за ~5 с и
  восстановление) и `mock-external` (доставка повторена после возврата), перезапуск compose с
  сохранением данных.
- **Где отражено:** `ROADMAP.md` (этап 10 отмечен завершённым), `packages/contracts`, `apps/api`,
  `apps/web`, `apps/docs`, `AGENTS.md`, `TIME_LOG.md`, `AI_USAGE.md`, коммит
  `feat(stage-10): security, reliability and UX polish` (`5d9edcf`).

### 17. Флоу проверки приложения и старт этапа 11 без ADR (26.12.2026, 12:24–12:32 UTC)

- **Правка пользователя:** «Ознакомься с DESC.md и ROADMAP.md. Подготовь флоу проверки приложения и
  сохрани в отдельный .md файл. После, начни этап 11 кроме adr. Когда дойдем до adr пунктов, задай
  вопросы по каждому, я отвечу и соберешь в .md файлы».
- **Что сделано:**
  - создан корневой `VERIFICATION.md` — пошаговый флоу проверки приложения (чистый запуск, БД/миграции/
    seed, админский и клиентский UI, API-команды, промокоды, интеграции/mock-external, безопасность,
    гонки, восстановление, UX, документация, итоговая таблица);
  - начат этап 11 без ADR-пунктов: создан `README.md` (возможности, архитектура, быстрый старт, порты,
    демо-данные и сценарий демонстрации, команды, структура, реализовано/не реализовано, ссылки на
    разделы 5–6); добавлена страница Fumadocs `ai-usage` и пункт навигации; обновлён `TIME_LOG.md`
    (не-ADR часть этапа 11) и `AI_USAGE.md` (раздел этапа 11); вычищены устаревшие места Fumadocs
    (миграции `0000`–`0004`, авто-миграции/seed, заглушки разделов, дубль в `features/index`,
    нейтральный футер, раздел «Нереализованное / Backlog» в `index`);
  - для соответствия приёмке чистого запуска `api` в Docker Compose теперь после миграций выполняет
    идемпотентный seed (`run-migrations` → `run-seed` → `main`); исправлены переменные mock-external в
    `.env.example` (`API_BASE_URL` вместо неиспользуемых `API_INTERNAL_URL`/`MOCK_API_BASE_URL`);
    подписи этапа в шапке/футере web заменены на нейтральные;
  - проверено: `pnpm lint`, `pnpm typecheck`, `pnpm test` (298), `pnpm build`; статическая проверка
    172 MDX-ссылок и 1025 TSDoc-ссылок `@link` (битых нет); чистый запуск `docker compose down -v` →
    `docker compose up --build -d --wait` (авто-миграции и seed, 15 таблиц, 5 миграций, exclusion
    constraint, повторный seed вставил 0); сквозной API smoke (OTP, бронь, `409`, перенос, отмена,
    промокод, публичная бронь, отмена в кабинете, 7 webhook-доставок `delivered`, входящие
    статус/replay/конфликт/noop/отмена); `Origin`/`400`/`413`; headless Chrome по web и
    `/docs/ai-usage`;
  - ADR-пункты этапа 11 (`tech-decisions`, `bukza-migration`, `commercial-estimate`) не создавались:
    по договорённости пользователю задаются вопросы по каждому, ответы собираются в `.md`-файлы
    ADR, после чего этап 11 финализируется и коммитится.
- **Где отражено:** `VERIFICATION.md`, `README.md`, `TIME_LOG.md`, `AI_USAGE.md`, `AGENTS.md`,
  `apps/docs/content/docs/ai-usage.mdx`, `apps/docs/content/docs/meta.json`,
  `apps/docs/content/docs/index.mdx`, `features/*`, `getting-started.mdx`,
  `integrations/mock-external.mdx`, `testing.mdx`, `contributing.mdx`, `apps/api/Dockerfile`,
  `.env.example`, `apps/web/src/routes/{index,__root}.tsx`, `ROADMAP.md` (не-ADR шаги этапа 11).

### 18. Ответы по ADR-разделам 5–6 и завершение этапа 11 (26.12.2026, 12:32–12:49 UTC)

- **Правка пользователя (ответы на вопросы по ADR):**
  - `tech-decisions`: TypeScript — знакомый язык команды; NestJS сохраняет структуру и позволяет
    добавлять расширения модульно; Next/SSR не нужны, TanStack Router + Query — стандарт для SPA;
    Drizzle — меньший оверхэд и достаточная популярность; решения по ИИ выбраны под стек и упрощают
    сопровождение кода человеком и ИИ; документация на старте упрощает разработку до 1.0; Luxon —
    из-за IANA-таймзон по умолчанию в отличие от `date-fns`.
  - `bukza-migration`: полной картины текущих процессов пока нет — её нужно получить; сначала
    параллельный запуск одного зала с проверкой в проде, затем подгонка «ручек» и пилот 1–2 недели.
  - `commercial-estimate`: ориентироваться на 3 месяца при условии согласованных UI и ТЗ.
- **Что сделано:**
  - созданы страницы Fumadocs `adr/tech-decisions` (ADR-005), `adr/bukza-migration` (ADR-006),
    `adr/commercial-estimate` (ADR-007) — инженерный стиль без воды, на основе ответов пользователя
    и ограничений прототипа (стек/архитектура/ограничения/развитие; инвентаризация → маппинг/импорт
    → пилот 1 зала 1–2 недели → волны/rollback; 3 месяца, объём, команда ~4,25 FTE, план по неделям,
    риски);
  - обновлены `adr/meta.json`, карта и статус в `index.mdx`, чекбоксы этапа 11 в `ROADMAP.md`
    (этап 11 отмечен завершённым), `TIME_LOG.md` (этап 11 — ~25 мин, итого этапы 1–11 — ~204 мин),
    `AI_USAGE.md` (раздел этапа 11 дополнен ADR и финальными проверками);
  - проверены `pnpm lint`, `pnpm typecheck`, `pnpm test` (298), `pnpm build`, 187 MDX- и 1025
    TSDoc-ссылок (битых нет), страницы ADR в собранном docs-контейнере.
- **Где отражено:** `apps/docs/content/docs/adr/{tech-decisions,bukza-migration,commercial-estimate}.mdx`,
  `apps/docs/content/docs/adr/meta.json`, `apps/docs/content/docs/index.mdx`, `ROADMAP.md`,
  `TIME_LOG.md`, `AI_USAGE.md`, коммит `feat(stage-11): documentation, rationale and delivery` (`b031320`).

### 19. `LOCAL_RUN.md` — простой запуск и перезапуск с нуля (26.12.2026)

- **Правка пользователя:** создать отдельный `LOCAL_RUN.md` с максимально простыми командами,
  сгруппированными по этапам с коротким описанием; предварительно протестировать; добавить ссылку в
  начало `README.md`; указать проверенную версию Linux и отдельно команды для Windows и Apple.
- **Что сделано:**
  - создан `LOCAL_RUN.md`: требования, адреса и демо-вход, для Linux — первый запуск (`.env` →
    `docker compose up --build -d` → `docker compose ps` → health-check), остановка с сохранением
    данных, перезапуск с нуля (`down -v` → `up --build -d`), полезные команды; отдельные разделы для
    Windows (PowerShell, `Copy-Item`, `curl.exe`) и macOS (`open`), пометка «не проверялось» для них;
  - ссылка `LOCAL_RUN.md` добавлена первой строкой после заголовка `README.md`; добавлен в карту
    репозитория `AGENTS.md`;
  - протестировано на Linux (Ubuntu 26.04.1 LTS, Docker 29.8.2, Docker Compose v5.5.1): чистый
    первый запуск после `down -v`, health `200`, Demo Studio с тремя залами; `down` → `up -d` с
    сохранением данных; повторный `down -v` → `up --build -d` с автоматическими миграциями и seed;
    web/docs/mock-external отвечают `200`.
- **Где отражено:** `LOCAL_RUN.md`, `README.md`, `AGENTS.md`, `REVS.md`.

### 20. Аудит и удаление лишних ограничений ширины (27.12.2026, 07:44 UTC)

- **Правка пользователя:** «Проверь стили. Много где используется max-w-md или max-w-2xl и в таком
  духе, там где не должно быть, например в тексте на главной и странице компонентов. Исправь».
- **Что сделано:**
  - убраны лишние `max-w-3xl`/`max-w-2xl` у заголовка и текста на главной web (`routes/index.tsx`)
    и документации (`apps/docs/app/(home)/page.tsx`), `max-w-2xl` у вступления витрины компонентов,
    `max-w-md` у сетки полей и `max-w-sm` у примеров Select/Combobox на `/ui-kit`;
  - убраны искусственные ограничения ширины страниц: `max-w-md` у `/login`, `max-w-4xl` у
    `/onboarding`, `max-w-5xl` у публичной страницы бронирования и её скелетона, `max-w-xl` у
    строки текста в общем скелетоне страницы;
  - оставлены обоснованные ограничения: общий контейнер `max-w-6xl`, компактные карточки
    ошибок/404, тосты (`max-w-sm`), обрезка таблиц/ссылок (`max-w-64`/`max-w-56`/`max-w-full`) и
    адаптивный `max-w-full` у скелетона;
  - проверено: `pnpm lint`, `pnpm typecheck`, `pnpm build`.
- **Где отражено:** `apps/web/src/routes/{index,ui-kit,login,onboarding}.tsx`,
  `apps/web/src/features/public-booking/public-booking-page.tsx`,
  `apps/web/src/components/layouts/loading-skeletons.tsx`, `apps/docs/app/(home)/page.tsx`, `REVS.md`.

### 21. Исправлена маска ввода телефона (27.12.2026, 07:58 UTC)

- **Правка пользователя:** «Некорректно работает поле ввода номера телефона (добавляет 7)».
- **Что сделано:** в `extractNationalPhoneDigits` префикс `+7` теперь отбрасывается сразу, пока
  значение начинается с `+7`, а не только после набора 11 цифр; одиночные введённые `7`/`8`
  трактуются как код страны/префикс. При посимвольном вводе `9000000001` маска сразу даёт
  `+7 (900) 000-00-01` без лишней `7`; вставка `8 (900) 000-00-01`, `+7 900 000-00-01`,
  `79000000001`, `9000000001` также нормализуется. Исправление действует для `/login`,
  публичного чекаута и формы админской брони (общий `formatRussianPhoneInput`).
- **Проверено:** `pnpm lint`, `pnpm typecheck`, `pnpm build`.
- **Где отражено:** `apps/web/src/features/auth/phone-format.ts`, `REVS.md`.
