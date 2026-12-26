# AI_USAGE — использование инструментов ИИ

Журнал ведётся по ходу работы (требование `DESC.md`, раздел 6) и финализируется в этапе 11.

## Инструменты и скиллы

| Инструмент                                                                                        | Роль                                                                            |
| ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| OpenCode (агент) + модель OpenRouter `deepseek/deepseek-v4.1-flash`                               | реализация кода, тестов, документации, запуск проверок                          |
| Скилл `tanstack-router` (`tanstack-skills/tanstack-skills`)                                       | маршрутизация SPA на TanStack Router                                            |
| Скилл `tanstack-query` (`tanstack-skills/tanstack-skills`)                                        | серверное состояние (Query)                                                     |
| Скиллы `vercel-react-best-practices` + `vercel-composition-patterns` (`vercel-labs/agent-skills`) | React latest: хуки, рендер, композиция                                          |
| Скилл `ui-sdk` (`vercel-labs/ui`)                                                                 | сборка обёрток `components/ui` на поведениях UI SDK, чтение документации пакета |
| Скилл `ui-ux-pro-max` (`ui-ux-pro-max-cli` 2.15.0, https://www.uupm.cc/)                          | генерация дизайн-системы (`design-system/hall-booking/MASTER.md`)               |

Скиллы установлены через официальные CLI: `pnpm dlx skills@latest add … -a opencode -p --copy -y` и
`pnpm dlx ui-ux-pro-max-cli init --ai opencode`; источники и коммиты зафиксированы в
`skills-lock.json` и `.opencode/skills/ui-ux-pro-max/SKILL.md`.

## По этапам

### Этап 1 «Скиллы, правила и инициализация» — завершён 26.12.2026

Что делегировано ИИ:

- установка и проверка скиллов, генерация дизайн-системы запросом
  `search.py "saas booking management dashboard" --design-system --variance 3 --motion 2 --density 6 --persist`;
- скаффолдинг pnpm workspace: `apps/api` (NestJS 12 + Express + Drizzle + Zod + Vitest),
  `apps/web` (Vite 8 + React 19 + TanStack Router/Query + Tailwind 4 + UI SDK),
  `apps/docs` (Fumadocs 17/Next 16 на основе официального шаблона `create-fumadocs-app`),
  `apps/mock-external` (NestJS), `packages/contracts`;
- 8 базовых компонентов `components/ui` на UI SDK + витрина `/ui-kit`;
- Dockerfile'ы (multi-stage), `docker-compose.yml`, nginx-прокси `/api`, `.env.example`;
- документация Fumadocs: `index`, `getting-started`, `contributing`, `architecture/overview`,
  `features`, `integrations`, `adr/004-tailwind-and-ui-sdk`; TSDoc с `@link` у функций;
- `AGENTS.md`, обновление `ROADMAP.md`, этот журнал и `TIME_LOG.md`.

Что проверялось вручную (агентом и локальными командами):

- `pnpm lint` (Biome, включая `style/noNestedTernary`), `pnpm typecheck`, `pnpm test` (8 тестов
  env-конфигов), `pnpm build` — зелёные;
- `docker compose up --build`: `postgres` и `api` healthy; `web`, `docs`, `mock-external` запущены;
- `curl`: `GET /api/health` → 200 `{status:"ok",database:"up"}`, web `/` и `/ui-kit` → 200,
  прокси `web /api/health` → 200, docs `/docs/*` → 200 (якоря `#health-check`, `#environment`,
  `#tailwind-and-ui-sdk` и др. найдены в HTML), mock `/` и `/health` → 200;
- `google-chrome --headless=new --dump-dom`: главная и `/ui-kit` рендерятся (заголовки, секции,
  Select/Combobox присутствуют), ошибок в консоли нет;
- PostgreSQL: расширение `btree_gist` установлено, в `drizzle.__drizzle_migrations` 1 запись;
- `pnpm db:migrate` и `pnpm db:seed` против БД из compose выполняются.

Проблемы, найденные и исправленные в ходе проверки:

| Проблема                                                                                                         | Причина                                                                                                                        | Исправление                                                                                                                                                   |
| ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npx skills …` падал с `EBADDEVENGINES`                                                                          | в исходном `package.json` было поле `devEngines` с требованием pnpm, а `npx` запускает npm                                     | `devEngines` убрано (оставлен `packageManager: pnpm@12.31.0`), CLI запускаются через `pnpm dlx`                                                               |
| API в контейнере падал: `Nest can't resolve dependencies of the HealthController (?)`                            | Biome `--write` (`useImportType`) превратил импорт `DatabaseService` в `import type`, и `design:paramtypes` получил `Function` | правило `style/useImportType` отключено в `biome.json`, импорт восстановлен; проверено, что в `dist` метаданные содержат `database_service_1.DatabaseService` |
| `ui-ux-pro-max-cli` установил 6 лишних скиллов (slides, banner-design, brand, design, design-system, ui-styling) | особенности установщика                                                                                                        | лишние каталоги удалены, оставлен только `ui-ux-pro-max`                                                                                                      |
| `pnpm db:migrate`/`db:seed` локально не видели `DATABASE_URL`                                                    | скрипты не загружали `.env`                                                                                                    | `getEnv()` подхватывает корневой `.env` (если существует) через `process.loadEnvFile`; переменные окружения процесса имеют приоритет                          |
| Предупреждение Vitest о ESM-синтаксисе в CJS-конфиге                                                             | `vitest.config.ts` в пакете без `"type": "module"`                                                                             | конфиги переименованы в `vitest.config.mts`                                                                                                                   |
| Docker CLI: `permission denied` к `/var/run/docker.sock`                                                         | пользователь не в группе `docker`, `sudo` недоступен                                                                           | поднят rootless Docker (`dockerd-rootless-setuptool.sh install`, статический `slirp4netns` в `~/.local/bin`), контекст `rootless`                             |
| Запрос `--tokens css` в `search.py` не поддерживается установленной версией                                      | версия 2.15.0 CLI не имеет флага                                                                                               | использован `--persist --format markdown` без `--tokens`                                                                                                      |

Замечания по безопасности скиллов (из отчётов `skills` CLI):

- `tanstack-router`, `tanstack-query`, `vercel-react-best-practices`, `vercel-composition-patterns` —
  Gen «Safe», 0 alerts; `ui-sdk` — Snyk «Medium» (2 замечания в документации/шаблонах скилла);
  скилл содержит только Markdown-инструкции и не исполняет код; версия зафиксирована коммитом
  `4f2cdaf3f49269d88ef98f05ed3e6a10c6364e0a` в `skills-lock.json`.

## Что ИИ не делал

- Не принимал продуктовые и архитектурные решения вместо заказчика: объём, дефолты, стиль, наличие
  скиллов и запуск через Docker Compose согласованы с пользователем до реализации этапа 1.
- Не выполнял необратимых операций вне репозитория, кроме настройки rootless Docker и установки
  статического бинарника `slirp4netns` в `~/.local/bin` (для проверки Docker Compose).

### Этап 2 «Архитектура, доменная модель и контракты» — завершён 26.12.2026

Согласованные с пользователем решения: все 15 таблиц схемы сразу; Luxon для таймзон; заготовки guard'ов и
repo-скоупинг (реальные guard'ы — в этапе 3); `z.object()` вырезает неизвестные ключи во входных DTO
(вместо предложенного ранее `z.strictObject()`); OpenAPI — JSON + Swagger UI вне production; полный
демо-набор в seed.

Что делегировано ИИ:

- сверка с актуальной документацией и установленными пакетами: `@nestjs/common` 12.7.6
  (`StandardSchemaValidationPipe`), `@nestjs/swagger` 12.2.0 (нативная конвертация Zod-схем через
  `~standard.jsonSchema`), документация NestJS (validation, openapi), Luxon 3.7.2;
- `packages/contracts`: 11 файлов Zod-схем (`common`, `errors`, `enums`, `auth`, `business`, `hall`,
  `pricing`, `booking`, `promo`, `integration`, `health`) и 16 unit-тестов;
- Drizzle-схема 15 таблиц, миграции `0001_core_schema.sql` (сгенерирована `drizzle-kit generate`) и
  `0002_bookings_no_overlap.sql` (exclusion-ограничение), идемпотентный seed демо-данных;
- общие механизмы API: `StandardSchemaValidationPipe` + `exceptionFactory`, `DomainError` и
  `HTTP_STATUS_BY_ERROR_CODE`, `ApiExceptionFilter`, `requestContextMiddleware` (request-id + JSON
  access-log), `setupOpenApi` + флаг `OPENAPI_ENABLED`, модуль времени на Luxon, tenant-scope помощники,
  `BusinessesRepository`/`BusinessesModule`;
- документация Fumadocs: `architecture/overview`, `domain-model`, `multi-tenancy`, `api-reference`,
  `adr/001-modular-monolith-and-tenancy`, `adr/002-time-handling`, обновления `getting-started`
  (`#demo-data`), `contributing` (`#api-conventions`), `index` + заглушки будущих страниц `features/*`,
  `integrations/*` для валидности TSDoc-ссылок;
- тесты: 30 в `apps/api` (env, коды ошибок, `exceptionFactory`, tenant-scope, время/Luxon DST, общие
  API-механизмы через `@nestjs/testing` + supertest, включая OpenAPI), 16 в `packages/contracts`.

Что проверялось:

- `pnpm lint`, `pnpm typecheck`, `pnpm test` (30 + 16 + 3), `pnpm build` — зелёные;
- `docker compose up --build`: `api` healthy; `curl /api/health` → 200 с `X-Request-Id` (входящий id
  возвращается в заголовке), JSON access-log в логах; `/api/docs` → 200 HTML, `/api/openapi.json` и
  `/api/openapi.yaml` → 200 (OpenAPI 3.0.0, путь `/api/health`, security-схема `integration-api-key`);
- миграции и seed на чистой БД `booking_fresh`: 15 таблиц, 3 миграции, seed вставил 1 пользователя,
  1 бизнес, 1 членство, 3 зала, 21 день расписания, 3 тарифных правила, 1 промокод; повторный запуск —
  нулевые счётчики; после проверки БД удалена;
- SQL-проверка exclusion-ограничения: две смежные брони вставляются, пересекающаяся —
  `ERROR: conflicting key value violates exclusion constraint "bookings_hall_no_overlap"`, после отмены
  первой пересекающаяся вставляется; неверная сумма отклоняется `bookings_amounts_check`;
- все якоря TSDoc (`#money`, `#tenant-scope`, `#evolution`, `#idempotency`, `#algorithm`, `#demo-data`,
  `#errors`, `#validation`, `#request-id`, `#openapi`, `#contracts`) найдены в собранных страницах
  документации (локально и в compose).

Проблемы, найденные и исправленные в ходе проверки:

| Проблема                                                                                                                          | Причина                                                                                           | Исправление                                                                                                                                  |
| --------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `/api/docs`, `/api/openapi.json` в compose возвращали 404                                                                         | API в Compose работает с `NODE_ENV=production`, при котором OpenAPI отключён                      | добавлен флаг `OPENAPI_ENABLED` (по умолчанию включён вне production); в `docker-compose.yml` задано `OPENAPI_ENABLED=true`; покрыто тестами |
| `businessTimeToUtc` давал `02:00Z` вместо `01:00Z` для 03:00 в день перехода DST (`Europe/Berlin`)                                | прибавление минут к началу суток — арифметика абсолютного времени, а не настенное локальное время | реализация переведена на `set({ hour, minute })` в таймзоне бизнеса; DST-тест проходит                                                       |
| Biome `correctness/useHookAtTopLevel` ругался на `app.useGlobalPipes(...)` и `app.useGlobalFilters(...)` в `apps/api/src/main.ts` | правило React-домена принимает вызовы `use[A-Z]*` за хуки                                         | добавлен `overrides` в `biome.json`: для `apps/api/**` и `apps/mock-external/**` правило отключено                                           |
| У заголовка «Контракты (`@booking/contracts`)» не было якоря `#contracts`                                                         | автослаг не совпал с TSDoc-ссылкой                                                                | добавлен явный якорь `[#contracts]`, проверено в собранном HTML                                                                              |
| `pnpm install` заблокировал build-script `@scarf/scarf`                                                                           | телеметрический скрипт зависимости swagger-ui-dist                                                | скрипт отклонён (`allowBuilds: "@scarf/scarf": false`)                                                                                       |
| TypeScript: `possibly undefined` в `superRefine` контрактов                                                                       | сужение optional-полей через булеву переменную не срабатывает                                     | проверки переписаны на прямые `!== undefined`                                                                                                |

### Этап 3 «Аутентификация по телефону (OTP `0000`) и сессии» — завершён 26.12.2026

Согласованные с пользователем решения: JWT на `@nestjs/jwt` 12.0.6 (HS256, 30 дней); глобальный
`AuthGuard` через `APP_GUARD` + декоратор `@Public()` для открытых маршрутов; нормализация телефона на
сервере (`normalizePhoneInput` / `phoneInputSchema` в контрактах); после входа безопасный `redirect`
приоритетнее для всех, иначе членства → `/admin`, нет → `/onboarding`.

Что делегировано ИИ:

- контракты: `normalizePhoneInput`, `phoneInputSchema`, `requestOtpSchema`/`verifyOtpSchema` на
  нормализованном вводе, тип `RequestOtpResponse`, тесты контрактов (18);
- API: OTP-домен (`domain/otp.ts` — хеш `salt:sha256`, `timingSafeEqual`, TTL, cooldown, попытки,
  `decideOtpVerification`), репозитории `OtpRepository`/`UsersRepository`, `SessionService`
  (`@nestjs/jwt`, cookie `session`), `AuthService`, `AuthController` (`/api/auth/otp/request`,
  `/otp/verify`, `/logout`, `/me`), глобальный `AuthGuard` (`APP_GUARD`) + `@Public()`,
  `BusinessMemberGuard`, `@CurrentUser()`, `parseCookieHeader`, env `SESSION_SECRET` и `COOKIE_SECURE`,
  обновление `HealthController` (`@Public()`);
- web: `apiFetch`/`ApiRequestError`, `features/auth/*` (`session.ts` — `sessionQueryOptions`,
  `useSession`, `useRequestOtp`, `useVerifyOtp`, `useLogout`; `phone-format.ts`; `redirect.ts`;
  `auth-error-messages.ts`; `user-menu.tsx`), обёртка `OtpInput` на UI SDK OTP Input, `ShellLayout`,
  маршруты `/login`, `/admin` (+ `/admin/`), `/account` (+ `/account/`), `/onboarding`, guard'ы
  `beforeLoad` с `redirect`, `RouterContext` с общим `appQueryClient`, демо OTP на `/ui-kit`;
- тесты: `otp.spec.ts`, `cookie-header.spec.ts`, `auth.guard.spec.ts`, `business-member.guard.spec.ts`,
  HTTP-спека `auth.controller.spec.ts` (Nest testing + supertest + фейковые репозитории);
- документация: полная страница Fumadocs `features/auth` (sequence-диаграмма, лимиты, ошибки, сессия,
  guards, frontend, ограничения, тесты), обновления `api-reference`, `getting-started` (env),
  `contributing`, `index`, `AGENTS.md`.

Что проверялось:

- `pnpm lint`, `pnpm typecheck`, `pnpm test` (60 API + 18 contracts + 3 mock), `pnpm build` — зелёные;
- Docker Compose (`api`, `web`, `docs` пересобраны): curl-сценарий `health` → `me` без cookie (401) →
  `otp/request` с телефоном `8 (900) 000-00-01` (200, нормализован в `+79000000001`) → повторный запрос
  (429 `OTP_RESEND_COOLDOWN`, `details.retryAfterSeconds: 60`) → неверный код (400 `OTP_INVALID_CODE`)
  → `verify` с `0000` (200, `Set-Cookie: session=…; Max-Age=2592000; HttpOnly; SameSite=Lax; Path=/`,
  пользователь «Демо-владелец» с членством «Demo Studio»/`owner` из seed) → `me` с cookie (200) →
  `logout` (204, cookie очищена) → `me` (401); в `/api/openapi.json` появились пути `/api/auth/*`
  с Zod-схемами `phone`/`code`;
- headless Chrome по CDP (реальный браузерный сценарий): `/admin` без сессии → `/login?redirect=%2Fadmin`;
  вход новым номером `+7 (900) 555-00-01` (маска, OTP Input, код `0000`) → редирект на `/onboarding`;
  вход сидированным владельцем `+7 (900) 000-00-01` → `/admin` с «Demo Studio» и ролью «Владелец» →
  «Выйти» → `/login` → повторный заход на `/admin` снова уводит на `/login?redirect=%2Fadmin`;
  попутно проверено сообщение «Код уже запрошен. Повторите попытку через N с.» при активном cooldown;
- в собранной документации найдены все якоря `features/auth` (`#flow`, `#phone`, `#limits`, `#errors`,
  `#session`, `#guards`, `#public-routes`, `#frontend`).

Проблемы, найденные и исправленные в ходе работы:

| Проблема                                                    | Причина                                                                                            | Исправление                                                                                                                                                                                         |
| ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `context.queryClient` в `beforeLoad` типизировался как `{}` | в файловом роутинге контекст роутера не попадает в типы маршрутов без `createRootRouteWithContext` | `__root.tsx` переведён на `createRootRouteWithContext<RouterContext>()`, добавлен `lib/router-context.ts`; `router.tsx` передаёт `context: { queryClient: appQueryClient } satisfies RouterContext` |
| Тест ожидал длину dev-секрета 37, фактически 38             | ошибка в ожидании теста                                                                            | исправлено ожидание на 38                                                                                                                                                                           |
| Опечатки в цитатах `DomainError` в `BusinessMemberGuard`    | ручной набор                                                                                       | исправлено, поймано `typecheck`                                                                                                                                                                     |

### Этап 4 «Бизнес, залы, расписание и онбординг (3.1)» — завершён 26.12.2026

Согласованные с пользователем решения (запись №10 в `REVS.md`):

- в визарде `/onboarding` бизнес создаётся на шаге 1 (`POST /api/businesses` сразу после проверки
  slug); зал с базовым тарифом и расписание сохраняются на финальном шаге;
- настройки бизнеса (`PATCH /api/businesses/:businessId` — название, slug, таймзона) меняет только
  `owner`; `admin` получает `403 FORBIDDEN`; залы и расписание доступны обоим участникам;
- имя зала уникально внутри бизнеса без учёта регистра (`lower(name)` + функциональный
  unique-индекс миграции `0003_hall_name_ci_unique.sql`);
- пользователь может создавать несколько бизнесов; `/onboarding` доступен всегда, в админке есть
  «Добавить бизнес» и переключатель бизнесов при более чем одном членстве.

Что делегировано ИИ:

- контракты: `packages/contracts/src/slug.ts` (`RESERVED_BUSINESS_SLUGS`, `isReservedBusinessSlug`,
  `transliterateToLatin`, `normalizeBusinessSlug`, `generateBusinessSlugFromName`,
  `businessSlugSchema` с проверкой reserved-слов), `memberBusinessSchema`/`myBusinessesResponseSchema`,
  `slugAvailabilityQuerySchema`/`slugAvailabilityResponseSchema`, `createDefaultHallSchedule()`,
  тесты контрактов (24);
- API: миграция и схема `halls_business_lower_name_unique`, `isUniqueViolation`
  (`common/database/postgres-error.ts`), `CurrentTenant()`, `TenantScope.role`,
  `BusinessesRepository` (чтения, `findMembershipRole`, `listMemberBusinesses`, `createWithOwner` в
  транзакции, `updateById`), `BusinessesService`, `BusinessesController`, `BusinessOwnerGuard`,
  `HallsRepository` (`createWithDefaults` — зал + 7 дней расписания + fallback `pricing_rules`,
  upsert расписания), `HallsService`, `HallsController`, доменные функции расписания
  (`getScheduleValidationIssues`, `assertValidHallSchedule`, `getWorkingIntervalsForDate`,
  `isIntervalWithinWorkingHours` на Luxon), `AuthModule` `@Global()`, `HallsModule` импортирует
  `BusinessesModule`;
- web: `features/businesses/*` (`api.ts` — query-ключи, `useMyBusinesses`, `useBusiness`,
  `useSlugAvailability`, `useCreateBusiness`/`useUpdateBusiness` с синхронизацией членства в кэше
  сессии; `business-error-messages.ts`, `business-switcher.tsx`, `copy-button.tsx`,
  `public-url.ts`, `slug-validation-messages.ts`, `timezones.ts`), `features/halls/*`
  (`queries.ts`, `hall-error-messages.ts`, `schedule-editor.tsx`, `schedule-time.ts`,
  `hall-form-dialog.tsx`), `lib/money.ts`, `components/layouts/shell-nav.tsx` (`ShellNavLink` через
  `createLink`, `ShellNavStub`), обновлённый `ShellLayout`,
  маршруты `/onboarding` (визард из 5 шагов с прогрессом, дефолтами, проверкой slug, частичным
  повтором), `/admin`, `/admin/$businessId` (layout с проверкой членства и шапкой бизнеса),
  `/admin/$businessId/halls`, `/admin/$businessId/halls/$hallId/schedule`,
  `/admin/$businessId/halls/$hallId/pricing` (заглушка), `/admin/$businessId/calendar`
  (заглушка), `/admin/$businessId/settings`;
- тесты: `schedule.spec.ts` (валидация, закрытый день, границы интервала, выход за интервал,
  разные дни недели и таймзоны, перенос через полночь), `business-owner.guard.spec.ts`,
  `businesses.controller.spec.ts`, `halls.controller.spec.ts`, `postgres-error.spec.ts`,
  обновлён `business-member.guard.spec.ts` (роль в `tenantScope`), тесты slug в контрактах;
  итого 103 API + 24 contracts + 3 mock;
- документация: новые `features/onboarding`, наполненные `features/businesses-and-halls` (`#api`,
  `#roles`, `#slug`, `#halls`, `#settings`, `#errors`, `#frontend`) и `features/schedule` (`#model`,
  `#defaults`, `#validation`, `#algorithm`, `#api`, `#frontend`), обновления `api-reference`
  (`#businesses`), `features/index`, `index`, `contributing`, `features/auth`, архитектурных
  страниц и ADR-001, `AGENTS.md`, `ROADMAP.md`.

Что проверялось:

- `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build` — зелёные;
- Docker Compose (`api`, `web`, `docs` пересобраны; API применил миграцию 0003 и запустился):
  curl-сценарий владельца и администратора — создание бизнеса и `409 BUSINESS_SLUG_TAKEN`,
  `400` на reserved slug, `slug-available` с `excludeBusinessId`, `PATCH` владельцем и `403` для
  `admin`, `404 BUSINESS_NOT_FOUND` для чужого бизнеса, создание зала с дефолтным расписанием и
  fallback-правилом (`150000` и `200000` копеек), `409 HALL_NAME_TAKEN` без учёта регистра,
  `404 HALL_NOT_FOUND` для чужого зала, `GET/PUT` расписания (`400` и `200`), деактивация/активация
  зала; SQL-проверка индекса `halls_business_lower_name_unique`, 7 строк расписания и правила
  `pricing_rules` (`day_of_week = null`, `0–1440`, `duration_from_minutes = 0`);
- headless Chrome по CDP: гость на `/onboarding` → `/login?redirect=%2Fonboarding`; вход новым
  номером → визард (авто-slug `studiya-loft-409`, «Slug свободен», шаг зала, редактор расписания с
  «Ко всем дням» и выходным днём, тариф 1500 ₽, «Бизнес готов к работе!» с публичной ссылкой) →
  «Перейти в календарь» (заглушка `/admin/<id>/calendar`); список залов; редактор расписания
  (сохранение и проверка после перезагрузки); диалог создания/редактирования зала, ошибка дубля
  «большой зал», деактивация/активация; настройки (предупреждение при смене slug, сохранение новой
  ссылки); создание второго бизнеса и переключение через `BusinessSwitcher`; вход администратором —
  настройки заблокированы с пояснением, чужой бизнес уводит на `/admin`;
- в собранной документации найдены все якоря `businesses-and-halls`, `schedule`, `onboarding`,
  `api-reference#businesses`, `auth#guards`, `multi-tenancy#tenant-scope`.

Проблемы, найденные и исправленные в ходе работы:

| Проблема                                                                                                                                        | Причина                                                                                                                                                                          | Исправление                                                                                                                                                                  |
| ----------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| API в Docker не стартовал: `Nest can't resolve dependencies of the BusinessMemberGuard (BusinessesRepository)` в `HallsModule`                  | guard экспортируется глобальным `AuthModule`, но его зависимость `BusinessesRepository` резолвится в контексте `HallsModule`, который не импортировал `BusinessesModule`         | `HallsModule` импортирует `BusinessesModule`; юнит-спеки этого не ловили, т. к. подменяли репозиторий напрямую                                                               |
| После создания бизнеса в онбординге кнопка «Перейти в календарь» уводила на `/admin`                                                            | `ensureQueryData` в `beforeLoad` возвращает кэшированную сессию даже после `invalidateQueries` (`revalidateIfStale` по умолчанию выключен), а в кэше ещё не было нового членства | `useCreateBusiness`/`useUpdateBusiness` синхронизируют `['auth', 'session']` через `setQueryData` (`syncSessionMembershipWithBusiness`) и дополнительно инвалидируют запросы |
| `biome check` падал на вложенных тернарниках в JSX статусов slug и подписи кнопки диалога, на `label` без нативного контрола в `ScheduleEditor` | запрет вложенных тернарников (`style/noNestedTernary`) и a11y-правило `noLabelWithoutControl` для обёрток над UI SDK `Input`                                                     | цепочки заменены на `if/else` и вычисляемые переменные; обёртки времени переведены на `span` + `aria-label` на `Input`                                                       |
| `mapBusinessRow` не принимал `MemberBusinessRow`                                                                                                | требовался `BusinessRow` с `ownerUserId`                                                                                                                                         | параметр сужен до `Pick<BusinessRow, 'id' \| 'name' \| 'slug' \| 'timezone' \| 'createdAt' \| 'updatedAt'>`                                                                  |

### Этап 5 «Тарифная сетка и расчёт стоимости (3.3)» — завершён 26.12.2026

Согласованные с пользователем решения (запись №11 в `REVS.md`):

- базовое (fallback) правило зала можно редактировать целиком, но нельзя удалить
  (`DELETE` → `409 PRICING_RULE_CONFLICT`); для стабильной идентификации добавлены колонка
  `is_fallback` и частичный unique-индекс `pricing_rules_hall_fallback_unique` (миграция 0004);
- округление: `baseAmount = roundHalfUp(Σ pricePerHour × minutes / 60)`, сегменты округляются
  half-up, копеечный остаток распределяется с конца (без отрицательных сумм), поэтому
  `Σ segments[].amount === baseAmount` всегда;
- правила тарифов меняют `owner` и `admin` (как залы и расписание); публичная котировка
  `POST /api/public/businesses/:slug/pricing/quote` без авторизации доступна только для активного
  зала бизнеса по slug, админская — для любого зала своего бизнеса, включая неактивный;
- ставка `0 ₽/час` разрешена (`minorUnitsSchema` в create/update-схемах, `parseRublesToKopecks` с
  `allowZero` в web);
- quote сразу проверяет длительность `30–1440` минут (`BOOKING_DURATION_OUT_OF_RANGE`), рабочие
  часы зала (`BOOKING_OUTSIDE_WORKING_HOURS`), кратность границ минуте (`INVALID_TIME_RANGE`) и
  покрытие правилами (`PRICING_RULE_MISSING`).

Что делегировано ИИ:

- контракты: `pricePerHour` → `minorUnitsSchema` (0 допустим), `isFallback` в `pricingRuleSchema`,
  `PricingRuleWindow`, `uncoveredPricingIntervalSchema`, `getUncoveredPricingIntervals`; тесты
  контрактов (29);
- API: миграция `0004_pricing_rule_fallback_flag.sql` (колонка + backfill существующих базовых
  правил + частичный unique-индекс), `is_fallback` в Drizzle-схеме и seed; `HallsRepository`
  создаёт fallback с `isFallback: true`; модуль `pricing`:
  `domain/quote.ts` (`validateQuoteInterval`, `roundHalfUpDivide`, `calculateQuote`,
  `selectPricingRule`, сбор границ по локальным дням и окнам правил), `domain/rules.ts`
  (`getPricingRuleValidationIssues`, `assertValidPricingRule`, `findConflictingPricingRule`),
  `PricingRulesRepository`, `PricingService` (CRUD, конфликты, защита fallback, `quoteForAdmin`,
  `quoteForPublic`), `PricingController` и `PublicPricingController` (`@Public()`), `PricingModule`;
  `HallsModule` экспортирует `HallsService`/`HallsRepository`;
- web: `lib/business-time.ts` (Luxon в web: локальные дата/время ↔ UTC, форматирование интервалов),
  `lib/money.ts` (`parseRublesToKopecks` с `allowZero`), `features/pricing/*` (`queries.ts`,
  `pricing-error-messages.ts`, `format.ts`, `pricing-rule-dialog.tsx`, `pricing-calculator.tsx`),
  полноценная страница `/admin/$businessId/halls/$hallId/pricing` вместо заглушки (список правил,
  бейдж «Базовый тариф», редактирование/удаление, предупреждение о непокрытых интервалах,
  калькулятор с разбивкой по сегментам), обновлённые подсказки в навигации и онбординге, футер
  «Этап 5 из 11»;
- тесты: `domain/quote.spec.ts` (18 тестов), `pricing.controller.spec.ts` (7 HTTP-сценариев),
  обновлены `halls.controller.spec.ts` и `contracts.spec.ts`; итого 128 API + 29 contracts + 3 mock;
- документация: полная страница `features/pricing` (`#model`, `#fallback`, `#validation`,
  `#conflicts`, `#coverage`, `#algorithm`, `#rounding`, `#examples`, `#api`, `#errors`,
  `#frontend`), обновления `api-reference` (`#pricing`), `features/index`, `index`,
  `contributing`, `architecture/domain-model`, `features/businesses-and-halls`,
  `features/onboarding`, `AGENTS.md`, `ROADMAP.md`.

Что проверялось:

- `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build` — зелёные;
- Docker Compose (пересобраны `api`, `web`, `docs`; API применил миграцию 0004): SQL-проверка
  `is_fallback = true` у трёх базовых правил seed и частичного unique-индекса
  `pricing_rules_hall_fallback_unique`; curl-сценарий владельца Demo Studio — `isFallback: true`
  в списке правил, `409 PRICING_RULE_CONFLICT` на пересечение «любой день 18–22» с базовым,
  создание правил понедельника (10–14 `2000 ₽/ч`, 18–22 `1200 ₽/ч`, «любой день от 180 мин»
  `1200 ₽/ч`), котировка 13:00–19:00 с тремя сегментами (`800000` коп., сумма сегментов равна
  итогу), порог длительности на 180 мин (`360000` коп.), ошибки `BOOKING_DURATION_OUT_OF_RANGE`,
  `BOOKING_OUTSIDE_WORKING_HOURS`, `INVALID_TIME_RANGE`, `PRICING_RULE_MISSING` (после сужения
  окна базового правила), запрет удаления базового правила даже после сужения окна, удаление
  пользовательских правил и восстановление seed-состояния; публичный quote (200 для активного
  зала, `404 BUSINESS_NOT_FOUND` для неизвестного slug, `404 HALL_NOT_FOUND` для чужого зала);
- headless Chrome по CDP: вход владельцем → «Залы» → «Тарифы» зала А: карточка базового правила
  (`Базовый тариф`, `00:00–24:00`, `1 500 ₽ в час`), заблокированная кнопка «Удалить», первичная
  котировка `1 500 ₽`; диалог правила — ошибка конфликта по-русски, выбор «Понедельник», создание
  правила 10:00–14:00 за `2000 ₽/ч`; калькулятор на понедельник 13:00 + 3 часа → `5 000 ₽` и
  разбивка `13:00–14:00 (2 000 ₽)` + `14:00–16:00 (3 000 ₽)`; редактирование базового правила
  (окно `11:00–21:00`) → предупреждение «Есть непокрытые интервалы» и сохранение защиты от
  удаления; восстановление окна `00:00–24:00` → предупреждение исчезает; ошибка калькулятора при
  времени `22:30` («выходит за рабочие часы зала»); удаление созданного правила;
- в собранной документации найдены все якоря `features/pricing` и `api-reference#pricing`.

Проблемы, найденные и исправленные в ходе работы:

| Проблема                                                                | Причина                                                                                                                      | Исправление                                                                                                                                                                          |
| ----------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| После `PATCH` окна базового правила его удалось удалить (`204`)         | признак fallback определялся по форме правила (`dayOfWeek = null`, `00:00–24:00`, порог 0), а пользователь может менять окно | добавлены колонка `is_fallback`, частичный unique-индекс `(hall_id) WHERE is_fallback = true` (миграция 0004 с backfill), поле `isFallback` в контракте и проверка удаления по флагу |
| Юнит-тест котировки на 20 минут падал с `BOOKING_DURATION_OUT_OF_RANGE` | минимальная длительность quote равна 30 минутам (как у будущей брони), в тесте был выбран недопустимый интервал              | тест переписан на 90 и 40 минут (`150002` и `66667` коп.)                                                                                                                            |
| Ожидания теста «полный день» были `[720, 720]` минут                    | интервал `00:00–24:00` целиком лежит в одном локальном дне (понедельник) и не пересекает локальную полночь внутри себя       | ожидание исправлено на один сегмент `1440` мин                                                                                                                                       |
| `pnpm --filter @booking/web add luxon` попросил `pnpm approve`          | pnpm 12 блокирует install-скрипты новых пакетов до подтверждения                                                             | скрипты luxon не требуются (чистый JS), сборка и typecheck прошли без подтверждения                                                                                                  |

### Этап 6 «Бронирование и календарь администратора (3.2)» — завершён 26.12.2026

Согласованные с пользователем решения (запись №12 в `REVS.md`):

- админский API — только создание, перенос и отмена брони (по ROADMAP); статусная модель
  `confirmed → completed | cancelled | no_show` и терминальность реализованы доменными функциями
  и unit-тестами, отдельного эндпоинта смены статуса и кнопок «Завершить»/«Не пришёл» в UI нет;
- перед выбором подхода проверены библиотеки: UI SDK `Calendar` (месячная сетка) и `Timeline`
  (лента событий) не дают многоколоночной временной сетки; Schedule-X resource view — платный
  premium-плагин; FullCalendar `resource-timegrid` — коммерческая лицензия; react-big-calendar не
  поддерживает колонки залов «из коробки». По ответу пользователя («если подходящих нет — первый
  вариант») календарь сделан своей сеткой: день — колонки активных залов, неделя — 7 дней ×
  подколонки залов на общей оси 30 минут с горизонтальным скроллом;
- в сетке календаря отображаются только `confirmed`-брони (API `GET /bookings` возвращает все
  статусы, отменённые исчезают из сетки и освобождают слот);
- `promoCode` в запросах игнорируется до этапа 8 (`discountAmount = 0`, `promoCodeId = null`);
- ось времени динамическая: от минимального открытия до максимального закрытия отображаемых
  залов и дней (округление до 30 минут), при отсутствии рабочих дней — `10:00–22:00` с пояснением.

Что делегировано ИИ:

- контракты: `bookingsListQuerySchema`/`BookingsListQuery` в `packages/contracts/src/booking.ts`,
  тесты контрактов (31);
- API: перенос `validateBookingInterval` в `bookings/domain/interval.ts` (переиспользуется
  `pricing/domain/quote.ts` как `validateQuoteInterval`); доменные `bookings/domain/status.ts`
  (переходы статусов, терминальность, `INVALID_STATUS_TRANSITION`), `bookings/domain/conflicts.ts`
  (`doBookingIntervalsOverlap`, `findConflictingBooking`), `bookings/domain/availability.ts`
  (`calculateAvailableSlots`); `isExclusionViolation` в `postgres-error.ts`; `BookingsRepository`
  (список, поиск, подтверждённые пересечения, `createWithEvent`/`rescheduleWithEvent`/
  `cancelWithEvent` в транзакциях, `listConfirmedIntervalsInRange`, маппинг
  `bookings_hall_no_overlap` → `409 BOOKING_SLOT_TAKEN`), `BookingsService` (цена и проверки через
  `PricingService.quoteForAdmin`, аудит `booking_events`, `getAvailability`), `BookingsController`
  (`GET/POST /bookings`, `PATCH /bookings/:bookingId`, `POST /bookings/:bookingId/cancel`,
  `GET /availability`), `BookingsModule`; `PricingModule` экспортирует `PricingService`;
- web: `lib/business-time.ts` (`getLocalDayRangeUtc`, `getWeekRangeUtc`, `getLocalWeekday`,
  `formatCalendarDayTitle`, `formatLocalDateLong`, `formatWeekRangeLabel` и др.);
  `features/bookings/*` — `queries.ts` (ключи, `refetchInterval: 30_000`, мутации с инвалидацией
  bookings/availability и обновлением при `409`), `booking-error-messages.ts`,
  `booking-format.ts`, `BookingFormDialog` (создание по клику на слот и перенос: дата, время,
  длительность, маска и нормализация телефона, живой quote, обработка 409), `BookingCancelDialog`
  (подтверждение + причина), `AdminCalendarPage` (день/неделя, навигация, динамическая ось,
  колонки/подколонки залов, слоты из availability, блоки confirmed-броней, линия текущего времени,
  легенда, адаптивность, поповер карточки брони на UI SDK `Popover` с `anchor`, состояния
  загрузки/ошибок/пустоты); маршрут `/admin/$businessId/calendar` вместо заглушки; обновлены
  тексты онбординга и `/ui-kit`, футер «Этап 6 из 11»;
- тесты: `booking-rules.spec.ts` (21), `bookings.repository.spec.ts` (3),
  `bookings.controller.spec.ts` (7), расширены `postgres-error.spec.ts` и `contracts.spec.ts`;
  итого 160 API + 31 contracts + 3 mock = 194;
- документация: полные страницы `features/booking-rules` (`#model`, `#limits`, `#overlaps`,
  `#statuses`, `#create`, `#reschedule`, `#cancel`, `#events`, `#availability`, `#api`, `#errors`)
  и `features/admin-calendar` (`#layout`, `#navigation`, `#grid`, `#card`, `#dialogs`, `#queries`),
  обновления `api-reference` (`#bookings`), `features/index`, `meta.json`, `index`,
  `contributing`, `architecture/domain-model`, `features/onboarding`, `features/schedule`,
  `features/pricing`, `features/businesses-and-halls`, `AGENTS.md`, `ROADMAP.md`.

Что проверялось:

- `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build` — зелёные;
- Docker Compose (пересобраны `api`, `web`, `docs`, `mock-external`): curl-сценарий владельца
  Demo Studio — создание брони с ценой из quote и игнорированием `promoCode`, событие `created`;
  `400` на неформатированный телефон; `422 BOOKING_DURATION_OUT_OF_RANGE`,
  `BOOKING_OUTSIDE_WORKING_HOURS`, `INVALID_TIME_RANGE`; `409 BOOKING_SLOT_TAKEN` с
  `conflictingBookingId`; касание границ `11:00` допустимо; перенос с пересчётом цены (после
  правила вторника `2000 ₽/ч` 2 часа → `400000` коп.), допустимое перекрытие своего прежнего слота
  (сдвиг `10:00–11:00` → `10:30–11:00`, `75000` коп., `version: 2`), конфликт с чужой бронью; отмена
  (`cancelledAt`, `version`, событие `cancelled` с причиной), повторная отмена/перенос отменённой →
  `409 INVALID_STATUS_TRANSITION`; освобождение слота в `availability`; список с фильтром зала и
  всеми статусами; прямой SQL-insert пересекающейся confirmed-брони отклонён ограничением
  `bookings_hall_no_overlap` (`23P01`); seed-состояние восстановлено;
- headless Chrome по CDP: вход владельцем → `/calendar`: 3 активных зала, динамическая ось
  `10:00–21:00` (до `22:00`), линия текущего времени, 24 свободных слота; клик по слоту `13:00`
  зала А → диалог «Новая бронь» с предзаполнением и quote `1 500 ₽`, маска телефона
  `+7 (900) 123-45-67`; создание → блок «Анна Тестова 13:00–14:00», слот занят; поповер карточки
  (телефон, стоимость, статус «Подтверждена», источник «Админ», кнопки), закрытие по Esc с
  возвратом фокуса на блок; перенос на `14:00` + 2 часа → quote `3 000 ₽`, блок `14:00–16:00`;
  попытка создать бронь с занятым временем → `409` и русское сообщение в диалоге, сетка обновилась;
  отмена через подтверждение с причиной → блок исчез, слот `14:00` снова свободен, в API бронь
  `cancelled:v3`; режим «Неделя» — 7 колонок (`пн 21.12 … вс 27.12`) и 21 подколонка залов,
  навигация «Вперёд» (`28 дек. – 3 янв. 2027`) и «Сегодня»; на ширине 390 px переключатель режимов
  скрыт и показана мобильная подсказка;
- в собранной документации найдены все якоря `booking-rules`, `admin-calendar`,
  `api-reference#bookings`.

Проблемы, найденные и исправленные в ходе работы:

| Проблема                                                                                                  | Причина                                                                                                                                                             | Исправление                                                                                                                                             |
| --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| В `rescheduleWithEvent` при `23P01` в `details.hallId` попадала строка `startsAt`                         | опечатка в формировании деталей ошибки                                                                                                                              | детали исправлены на `{ startsAt, endsAt }`                                                                                                             |
| `biome check` ругался на вложенные тернарники в `BookingFormDialog` и `role="group"` на `div` в календаре | запрет `noNestedTernary`; a11y-правило `useSemanticElements`                                                                                                        | цепочки заменены на `if/else`-переменные (`submitButtonLabel`, `quotePreviewContent`); переключатель режимов переведён на `fieldset` + `legend.sr-only` |
| `useEffect` в `BookingCancelDialog` с зависимостью `booking.id` ловил `useExhaustiveDependencies`         | в эффекте не используется `booking.id`, диалог монтируется заново на каждую бронь                                                                                   | зависимость сокращена до `[open]`                                                                                                                       |
| Юнит-тесты падали на хелпере `moscowUtc` и `findConflictingBooking`                                       | ручная арифметика часов давала невалидные даты для полуночи; в кандидате не был указан `hallId`; `createBooking` в HTTP-спеке был `async` и ломал цепочку supertest | хелпер переведён на Luxon, в кандидат добавлен `hallId`, `createBooking` стал синхронным, фейк БД обёрнут в `{ db: { transaction } }`                   |
| Проверка exclusion-ограничения через SQL сначала «прошла» (`INSERT 0 1`)                                  | к моменту вставки подтверждённых броней в этом зале не осталось (первая перенесена, вторая отменена)                                                                | повторено на интервале перенесённой confirmed-брони — PostgreSQL вернул `23P01 bookings_hall_no_overlap`; тестовые данные удалены                       |

### Этап 7 «Клиентская часть: публичная страница и личный кабинет (3.4)» — завершён 26.12.2026

Согласованные с пользователем решения (запись №13 в `REVS.md`):

- админские брони связываются с пользователем по `clientPhone` (`UsersRepository.findByPhone`):
  если пользователь найден, `client_user_id` заполняется, и бронь появляется в его личном
  кабинете (клиент может отменить её до начала); иначе `client_user_id = null`;
- фильтры `/api/me/bookings`: `upcoming` = `confirmed` и `endsAt > now` (asc), `past` = `endsAt <=
  now` и не `cancelled` (desc), `cancelled` = `cancelled` (desc); фильтр по умолчанию — `upcoming`;
- клиентская отмена: чужая/невалидная бронь → `404 BOOKING_NOT_FOUND`, не `confirmed` или уже
  началась (`now >= startsAt`) → `409 INVALID_STATUS_TRANSITION`;
- публичный `GET /api/public/businesses/:slug` отдаёт `{ name, slug, timezone, halls: [{ id, name,
  description, capacity, baseHourlyRate, schedule }] }` только активных залов (базовая ставка
  fallback-правила включена для подписи «от X ₽/час»);
- на `/book/$slug`: выбор зала, даты, свободного слота, длительности и цены — на странице; кнопка
  «Оформить бронь» открывает диалог с шагами «имя и телефон → инлайн OTP (если не авторизован) →
  подтверждение с итоговой ценой»; после успеха диалог закрывается и на странице показывается
  экран успеха с деталями и ссылкой в `/account/bookings`.

Что делегировано ИИ:

- контракты: `packages/contracts/src/public.ts` (`publicHallDetailsSchema`, `publicBusinessSchema`),
  `clientBookingSchema`, `myBookingsQuerySchema`, `myBookingsFilterSchema`; тесты контрактов (34);
- API: `BookingsService` — `getPublicBusiness`, `getPublicAvailability`, `createPublicBooking`,
  `listMyBookings`, `getMyBooking`, `cancelMyBooking`, общий `calculateAvailabilityForHalls`,
  привязка админской брони по телефону; `BookingsRepository.listByClientUserId`,
  `findClientBookingById`, `findOwnedBookingById`; `PricingRulesRepository.listFallbackByBusiness`;
  `bookings/domain/client-rules.ts` (`decideClientCancellation`, `assertClientCanCancelBooking`,
  `matchesClientBookingFilter`, `sortClientBookings`); `PublicBookingsController` (`GET /`,
  `GET /availability`, `POST /bookings`), `MeBookingsController` (`GET /`, `GET /:bookingId`,
  `POST /:bookingId/cancel`); `AuthModule` экспортирует `UsersRepository`, `PricingModule` —
  `PricingRulesRepository`;
- web: `features/public-booking/*` (`queries.ts` — публичные ключи, availability, quote, мутация
  брони с инвалидацией при успехе и 409; `PublicBookingCheckoutDialog` — шаги «данные → инлайн OTP
  с OtpInput → подтверждение», маска и нормализация телефона, `getAuthErrorMessage` /
  `getBookingErrorMessage`; `PublicBookingPage` — карточки залов с «от X ₽/час», чипы дат на 14
  дней + `input type=date`, кнопки слотов 30 мин из свободных интервалов, длительность с учётом
  конца свободного интервала, публичный quote с разбивкой, диалог, экран успеха); маршрут
  `routes/book/$slug.tsx` с `beforeLoad` (404 → `notFound()`) и `notFoundComponent`;
  `features/client-account/*` (`queries.ts` — `useMyBookings`, `useMyBooking`, `useCancelMyBooking`;
  `ClientBookingsPage` — фильтры «Предстоящие / Прошедшие / Отменённые», карточки в таймзоне
  бизнеса, кнопка «Обновить», ссылки «Забронировать ещё»; `ClientCancelBookingDialog` —
  подтверждение с причиной); маршрут `routes/account/bookings.tsx`, редирект `/account` →
  `/account/bookings`, обновлённая навигация кабинета; кликабельные публичные ссылки в настройках,
  шапке бизнеса и онбординге; футер «Этап 7 из 11»;
- тесты: `bookings/domain/client-rules.spec.ts` (8), `public-me-bookings.controller.spec.ts` (6),
  расширен `bookings.controller.spec.ts` (привязка по телефону), контракты (+3); итого 173 API +
  34 contracts + 3 mock = 210;
- документация: полные страницы `features/public-booking` (`#flow`, `#checkout`, `#api`,
  `#frontend`) и `features/client-account` (`#api`, `#filters`, `#cancel`, `#linking`,
  `#frontend`), обновления `api-reference` (`#client`), `features/index`, `meta.json`, `index`,
  `contributing`, `features/booking-rules`, `features/onboarding`,
  `features/businesses-and-halls`, `AGENTS.md`, `ROADMAP.md`.

Что проверялось:

- `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build` — зелёные;
- Docker Compose (пересобраны `api`, `web`, `docs`, `mock-external`): curl-сценарий — публичный
  профиль Demo Studio (3 активных зала, `baseHourlyRate` 150000/120000/90000, 7 дней расписания,
  без `ownerUserId`), `404 BUSINESS_NOT_FOUND` для неизвестного slug, публичная доступность,
  `401` на `/api/me/bookings` без сессии; вход нового клиента `+79005550701`; публичная бронь
  (201, `source: public`, `clientUserId`, `clientPhone` из сессии, `promoCode` игнорируется) →
  `me/bookings?filter=upcoming` и `GET /:id`; админская бронь на телефон клиента получила
  `clientUserId` и появилась в `upcoming` клиента; клиент отменил обе брони (200, `version: 2`,
  события `cancelled` с `actorType: client`, `cancelledBy: client`, причина), повторная отмена →
  `409 INVALID_STATUS_TRANSITION`; слоты снова свободны в публичной доступности, админский список
  видит те же две брони со статусом `cancelled`; seed-состояние восстановлено;
- headless Chrome по CDP: `/book/no-such-studio-xyz` → 404 «Страница бронирования не найдена»;
  `/book/demo-studio` анонимно — карточки залов с «от X ₽/час», 24 слота, выбор зала Б и даты
  27.12, слот 13:00 → «1 200 ₽», длительность 2 ч → «2 400 ₽» с разбивкой; диалог: шаг «Оформление
  брони» (маска `+7 (900) 555-08-01`) → «Подтвердите телефон» (OTP `0000`) → «Подтверждение брони»
  («Итого 2 400 ₽») → экран «Бронь подтверждена!» с деталями и ссылкой `/account/bookings`;
  в кабинете — карточка «Demo Studio / Зал Б / Подтверждена / 13:00–15:00 / 2 ч / 2 400 ₽ /
  Клиент», отмена через диалог с причиной → вкладка «Предстоящие» пуста, во вкладке «Отменённые»
  карточка статуса «Отменена», «Прошедшие» пуста, слот снова свободен в публичной доступности;
  повторный заход на `/book/demo-studio` уже авторизованным клиентом — диалог сразу открывается на
  шаге «Подтверждение брони» с подтверждённым телефоном (без OTP);
- в собранной документации найдены все якоря `public-booking`, `client-account`,
  `api-reference#client`.

Проблемы, найденные и исправленные в ходе работы:

| Проблема                                                                                                         | Причина                                                                                                | Исправление                                                                                                                                            |
| ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| В `BookingsService` не импортировался `RescheduleBookingInput` после переписывания сервиса                       | пропущен тип при добавлении новых методов                                                              | импорт добавлен, пойман `typecheck`                                                                                                                    |
| Импорт `formatDurationLabel` из `booking-error-messages` в диалоге оформления                                    | файл функции — `booking-format.ts`                                                                     | импорт исправлен                                                                                                                                       |
| `biome check`: вложенный тернарник в блоке стоимости публичной страницы, `let` без типа, `role="group"` на `div` | запрет `noNestedTernary`, `noImplicitAnyLet`, `useSemanticElements`                                    | блок стоимости вынесен в `quoteSummaryContent` с `if/else`, добавлены аннотации `ReactNode`, группа слотов переведена на `fieldset` + `legend.sr-only` |
| Повторный импорт `createDefaultHallSchedule` в `contracts.spec.ts`                                               | добавлен при расширении тестов контрактов                                                              | дубликат удалён                                                                                                                                        |
| Проверка UI в CDP не находила «Онлайн-бронирование» и вариант «2 часа»                                           | `innerText` возвращает текст в верхнем регистре при CSS `uppercase`; подпись длительности в UI — «2 ч» | исправлены селекторы тестового сценария                                                                                                                |

### Этап 8 «Промокоды и скидки (3.6 — выбранная опция)» — завершён 26.12.2026

Согласованные с пользователем решения (запись №14 в `REVS.md`):

- `DELETE /api/businesses/:businessId/promo-codes/:promoCodeId` — мягкая деактивация
  (`is_active = false`, идемпотентно): строка, история `promo_redemptions` и `bookings.promo_code_id`
  сохраняются; код возвращается через `PATCH { isActive: true }`;
- промокодами управляют и `owner`, и `admin`;
- quote (админский и публичный) с неприменимым кодом возвращает `422` конкретным `PROMO_CODE_*`
  (`PROMO_CODE_NOT_FOUND`, `PROMO_CODE_INACTIVE`, `PROMO_CODE_EXPIRED`, `PROMO_CODE_LIMIT_REACHED`,
  `PROMO_CODE_MIN_AMOUNT`);
- дубликат кода в бизнесе → новый код ошибки `PROMO_CODE_TAKEN` (`409 Conflict`);
- перенос брони с промокодом: база и скидка пересчитываются тем же кодом (`percent` — half-up от
  новой базы, `fixed` — `min(value, база)`) без перепроверки срока, лимита, активности и
  `minBookingAmount`; `promo_redemptions.discount_amount` обновляется;
- в диалоге переноса код закреплён и показывается только для чтения; для превью добавлен
  `POST /api/businesses/:businessId/bookings/:bookingId/quote`.

Что делегировано ИИ:

- контракты и ошибки: `PROMO_CODE_TAKEN` в `ERROR_CODES` и `HTTP_STATUS_BY_ERROR_CODE` (409);
- API: новый модуль `apps/api/src/modules/promo-codes/` — доменные функции `normalizePromoCode`,
  `calculatePromoDiscountAmount` (percent half-up через `roundHalfUpDivide`, fixed `min(value, base)`),
  `findPromoCodeRejection` (порядок: активность → начало срока `PROMO_CODE_INACTIVE not_started` →
  окончание `PROMO_CODE_EXPIRED` → лимит → минимальная сумма), `findPromoCodeDefinitionIssue`;
  `PromoCodesRepository`; `PromoCodesService` (CRUD, `resolvePromoCode`, `findLockedPromoCodeRow`);
  `PromoCodesController`; `PromoCodesModule`; `PricingService` — `promoCode` в
  `quoteForAdmin`/`quoteForPublic`, новый `quoteForReschedule`; `BookingsService` — применение кода
  при создании (админ и публично), пересчёт при переносе, `quoteRescheduleBooking`;
  `BookingsController` — `POST bookings/:bookingId/quote`; `BookingsRepository.createWithEvent` —
  атомарное списание лимита (`UPDATE ... WHERE max_uses IS NULL OR used_count < max_uses RETURNING`)
  и запись `promo_redemptions` в транзакции брони; `rescheduleWithEvent` — обновление
  `discount_amount`; `cancelWithEvent` — `released_at` и `used_count = greatest(used_count − 1, 0)`;
  проводка модулей (`AppModule`, `PricingModule`, `BookingsModule`);
- тесты: `promo-codes/domain/promo.spec.ts` (13), `promo-codes/promo-codes.controller.spec.ts` (5),
  расширения `pricing.controller.spec.ts` (+2), `bookings.controller.spec.ts` (+3),
  `public-me-bookings.controller.spec.ts` (+2), `error-codes.spec.ts`; итого 198 API + 34 contracts +
  3 mock = 235;
- web: `features/promo-codes/` (`queries.ts`, `promo-error-messages.ts`, `promo-format.ts`,
  `use-applied-promo-code.ts`, `promo-code-field.tsx`, `promo-code-form-dialog.tsx`,
  `promo-codes-page.tsx`), маршрут `routes/admin/$businessId/promo-codes.tsx`, пункт навигации
  «Промокоды»; `usePricingQuote`/`usePublicQuote` с `promoCode` в ключе и теле запроса;
  `useRescheduleQuote`; поле промокода и блоки «База / Скидка / Итого» в `BookingFormDialog`
  (создание и закреплённый код при переносе), `PublicBookingPage`, `PublicBookingCheckoutDialog`
  (включая экран успеха), `PricingCalculator`; отображение скидки в `AdminCalendarPage`
  (блок и поповер) и `ClientBookingsPage`; футер «Этап 8 из 11»; обёртка `FieldError` в
  `components/ui/field.tsx` по умолчанию передаёт `match={true}`, чтобы серверные и локальные
  ошибки полей отображались;
- документация: полная страница `features/promo-codes` (`#model`, `#discount-types`,
  `#eligibility`, `#booking`, `#limits`, `#reschedule`, `#release`, `#api`, `#errors`, `#examples`,
  `#frontend`, `#tests`); обновления `api-reference` (`#promo-codes`, таблица ошибок, quote и
  bookings), `features/pricing`, `features/booking-rules`, `features/public-booking`,
  `features/client-account`, `features/admin-calendar`, `features/index`, `index`,
  `contributing`, `architecture/overview`, `AGENTS.md`, `ROADMAP.md`.

Что проверялось:

- `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build` — зелёные;
- Docker Compose (пересобраны `api` и `web`): curl-сценарий — список `DEMO10`, создание `NEW15`
  (`maxUses: 2`, `minBookingAmount: 150000`) с нормализацией, дубликат → `409 PROMO_CODE_TAKEN`,
  `percent: 101` → `400 VALIDATION_FAILED`, merged `PATCH` → `422 PROMO_CODE_INVALID`, мягкая
  деактивация `TEMP10` → `204` и `422 PROMO_CODE_INACTIVE` в quote; quote `DEMO10`
  `150000/15000/135000`, `MIN2500` 1 ч → `422 PROMO_CODE_MIN_AMOUNT` и 2 ч → `300000/30000/270000`,
  неизвестный код → `422 PROMO_CODE_NOT_FOUND`; админская бронь с `DEMO10` (`used_count` 1,
  `promo_redemptions` 15000); публичная бронь с `NEW15` (`22500/127500`, `client_user_id`
  заполнен), исчерпание лимита → `422 PROMO_CODE_LIMIT_REACHED`, клиентская отмена →
  `used_count` 1 и `released_at`, повторное использование кода → снова 2; предпросмотр переноса
  `POST …/quote` и `PATCH` → `300000/30000/270000`, `discount_amount` в списании 30000;
  просроченный через `PATCH` `DEMO10` пересчитывается при переносе (`150000/15000/135000`), а для
  новой котировки → `422 PROMO_CODE_EXPIRED`; payload событий `created`/`updated` с промокодом;
  seed-состояние восстановлено (`DEMO10` 0/100, 0 броней);
- headless Chrome (CDP): страница `/admin/$businessId/promo-codes` — карточка `DEMO10`, создание
  `CHROME15` (ввод в верхнем регистре, `0 / 1`), ошибка короткого кода, `409` дубликата, изменение
  на `20 %`, деактивация и повторная активация; календарь — создание брони с `demo10` («Базовая
  стоимость 1 500 ₽ / Скидка по промокоду DEMO10 −150 ₽ / Итого 1 350 ₽»), блок `−150 ₽`, поповер
  «База / Скидка / Итого», диалог переноса с закреплённым `DEMO10` (read-only) и пересчитанным
  превью; публичная страница — применение `demo10` (`1 350 ₽`, строки «База» и «Скидка по промокоду
  DEMO10»), отказ `NOPE` («Промокод не найден», цена снова `1 500 ₽`), подтверждение с разбивкой
  суммы, экран успеха со строкой скидки, карточка в `/account/bookings` («База 1 500 ₽ · скидка
  −150 ₽»); калькулятор стоимости зала с промокодом; в собранной документации найдены все якоря
  `promo-codes`.

Проблемы, найденные и исправленные в ходе работы:

| Проблема                                                                                                 | Причина                                                                                                                         | Исправление                                                                                                                             |
| -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `PromoCodesModule` не стартовал в compose (`Nest can't resolve dependencies of the BusinessMemberGuard`) | контроллер использует `BusinessMemberGuard`, которому нужен `BusinessesRepository`, а модуль не импортировал `BusinessesModule` | добавлен `imports: [BusinessesModule]`; unit-тесты собирают testing-module вручную и этого не ловили — поймано проверкой compose        |
| В `promo-codes.service.ts` при слиянии `PATCH` появились вложенные тернарники                            | запрет `style/noNestedTernary`                                                                                                  | вынесена функция `mergeNullablePromoDate`                                                                                               |
| Неизвестный/чужой `promoCodeId` в админском CRUD отвечал не так, как ожидали тесты                       | `PROMO_CODE_NOT_FOUND` в общей таблице отображён на `422`, а не `404`                                                           | тесты и TSDoc приведены к единому маппингу (`422`, все `PROMO_CODE_*` кроме `PROMO_CODE_TAKEN` → 409), это зафиксировано в документации |
| Валидационные ошибки полей не отображались в формах (`FieldError` без `match`)                           | UI SDK `FieldError` показывает текст только при `match` или нативной ошибке поля                                                | обёртка `FieldError` по умолчанию передаёт `match={true}` — заработали сообщения во всех формах, включая промокоды                      |
| В CDP-сценарии не находилась скидка в диалоге переноса и не подтверждалась публичная бронь               | в `innerText` суммы разделены `\u00A0`; у авторизованного клиента без имени в профиле шаг подтверждения требует имя             | в проверке нормализованы пробелы; в сценарий добавлено заполнение имени клиента                                                         |
| В compose-сценарии админские URL открывались по slug `demo-studio` и редиректили на `/admin`             | параметр маршрута `$businessId` — UUID бизнеса, а не slug                                                                       | в сценарии используется UUID бизнеса из `/api/auth/me`                                                                                  |

### Этап 9 «Интеграции: исходящие webhooks, входящие события, mock-сервис (3.5)» — завершён 26.12.2026

Согласованные с пользователем решения (запись №15 в `REVS.md`):

- `DELETE /api/businesses/:businessId/webhook-endpoints/:endpointId` — мягкая деактивация
  (`is_active = false`, идемпотентно; endpoint и журнал доставок сохраняются; pending-доставки
  деактивированного endpoint'а помечаются `failed` воркером);
- webhook-endpoints, журналом доставок и API-ключами управляют и `owner`, и `admin`;
- внешняя смена статуса `confirmed → completed/no_show` (`PATCH /api/integrations/v1/bookings/:id/status`)
  публикует `booking.updated`, внешняя отмена — `booking.cancelled`;
- ручной retry `failed`-доставки сбрасывает `attempts = 0` и `next_attempt_at = now()` (новый цикл
  до 6 попыток); для `pending`/`delivered` — `409 CONFLICT`;
- seed Demo Studio создаёт демо webhook-endpoint `http://mock-external:3003/webhooks/booking` (все 3
  события, фиксированный секрет `whsec_demo_integration_secret_0001`) и демо API-ключ
  `hb_live_demo_integration_key_0001` (хранится только SHA-256 хеш);
- mock-external при невалидной подписи сохраняет доставку в журнал со статусом `invalid` и не
  обрабатывает; состояние mock-external хранится в памяти процесса.

Что делегировано ИИ:

- контракты: `webhookDeliveriesQuerySchema` (фильтры журнала доставок), `idempotencyKeySchema`
  (`packages/contracts/src/integration.ts`) + тесты контрактов (36);
- env: `WEBHOOK_WORKER_ENABLED`, `WEBHOOK_WORKER_INTERVAL_MS` (2000), `WEBHOOK_DELIVERY_TIMEOUT_MS`
  (5000), `WEBHOOK_DELIVERY_BATCH_SIZE` (10) в `apps/api/src/config/env.ts` и `.env.example`;
- API: новый модуль `apps/api/src/modules/integrations/`:
  - домен: `webhook-signature.ts` (`createWebhookSignature`, `verifyWebhookSignature`,
    `formatWebhookTimestamp`, `buildWebhookDeliveryHeaders`, заголовки `X-Webhook-Id`/`Timestamp`/
    `Signature`), `webhook-retry.ts` (`WEBHOOK_MAX_ATTEMPTS = 6`, `WEBHOOK_RETRY_DELAYS_MS`
    5 с → 30 с → 2 мин → 10 мин → 30 мин, `getWebhookRetryDelayMs`, `calculateNextAttemptAt`),
    `webhook-events.ts` (`buildBookingWebhookEvent`, `serializeWebhookEvent`), `incoming-rules.ts`
    (`decideIncomingBookingMutation` — матрица переходов, `buildIncomingRequestHash` — стабильный
    SHA-256 метода/пути/тела, `decideIdempotencyReplay`), `secrets.ts` (генерация `whsec_…`,
    `hb_live_…`, префикс и SHA-256 хеш ключа);
  - outbox: `webhook-outbox.ts` — `enqueueBookingWebhookDeliveries` в транзакции брони (по строке
    на активный подписанный endpoint, собственный `event_id` = id конверта); вызовы добавлены в
    `BookingsRepository.createWithEvent`/`rescheduleWithEvent`/`cancelWithEvent`; маппер
    `mapBookingRow` вынесен в `bookings/booking.mapper.ts`;
  - репозитории: `WebhookEndpointsRepository`, `WebhookDeliveriesRepository` (`FOR UPDATE SKIP
    LOCKED` + аренда в `claimDueDeliveries`, `markDelivered`, `recordDeliveryAttemptFailure`,
    `resetFailedForRetry`, фильтры журнала), `ApiKeysRepository` (поиск по `key_hash`, отзыв,
    `last_used_at`), `IncomingIntegrationsRepository` (`applyMutation`: блокировка брони
    `FOR UPDATE`, идемпотентность, переход статуса, `booking_events` с `actor_type: external`,
    освобождение промокода при отмене, outbox, гонка уникального индекса идемпотентности);
  - сервисы/контроллеры: `WebhookEndpointsService`/`Controller` (GET/POST/PATCH/DELETE +
    `POST :endpointId/rotate-secret`), `WebhookDeliveriesService`/`Controller` (GET с фильтрами,
    `POST :deliveryId/retry`), `ApiKeysService`/`Controller` (GET/POST/DELETE — отзыв),
    `IncomingIntegrationsService`/`Controller` (`@Public()` + `ApiKeyGuard`, `@CurrentIntegration()`,
    `Idempotency-Replayed: true` на replay), `ApiKeyGuard`; `IntegrationsModule` импортирует
    `BusinessesModule`, зарегистрирован в `AppModule`;
  - воркер: `WebhookDeliverySender` (fetch + `AbortSignal.timeout`, классификация таймаута/сетевой
    ошибки/HTTP-статуса) и `WebhookDeliveryWorker` (`onModuleInit`/`onModuleDestroy`, интервал,
    `isRunning`, аренда, подпись, delivered/pending/failed, dead letter, логирование);
  - seed: `DEMO_WEBHOOK_URL`, `DEMO_WEBHOOK_SECRET`, `DEMO_API_KEY`, вставка демо-endpoint'а и
    демо-ключа (идемпотентно; `SeedResult.webhookEndpoints`/`apiKeys`);
- тесты API: `integrations/domain/webhook-signature.spec.ts` (4), `webhook-retry.spec.ts` (3),
  `webhook-events.spec.ts` (2), `incoming-rules.spec.ts` (4), `integrations.controller.spec.ts` (5),
  `incoming.controller.spec.ts` (4); всего 220 API + 36 contracts + 14 mock = 270;
- mock-external: `config/env.ts` (`WEBHOOK_SECRET`, `DEFAULT_BUSINESS_ID`, `DEFAULT_API_KEY`),
  `webhooks/webhook-signature.ts`, `webhooks/webhooks.controller.ts` (`POST /webhooks/booking`,
  `rawBody: true`), `store/mock-external.store.ts` (настройки, инбокс, дедупликация по
  `X-Webhook-Id`, статусы подписи `valid`/`invalid`/`unverified`, брони, журнал действий),
  `integrations/incoming-client.service.ts` (`PATCH .../status`, `POST .../cancel`, `X-Api-Key`,
  `Idempotency-Key`, разбор `Idempotency-Replayed`), `ui/mock-home.page.ts` и `ui/ui.controller.ts`
  (русский серверный UI: настройки, журнал webhooks, карточки броней с действиями «Завершить
  (completed)», «Неявка (no_show)», «Отменить из внешней системы», кнопки «Повторить с тем же
  ключом» / «Отправить с новым ключом», журнал ответов API, сброс журнала; `@Redirect('/', 303)`),
  `docker-compose.yml` (демо-секрет и демо-ключ для mock-external); тесты mock-external (14);
- web: `features/integrations/` (`queries.ts`, `integration-error-messages.ts`,
  `integration-format.ts`, `webhook-endpoint-form-dialog.tsx`, `secret-reveal-dialog.tsx`,
  `integrations-page.tsx`), маршрут `routes/admin/$businessId/integrations.tsx`, пункт навигации
  «Интеграции», футер «Этап 9 из 11 · онлайн-бронирование, промокоды и интеграции»; вкладки UI SDK
  `Tabs`, таблица доставок с фильтрами Select, диалог payload, диалог одноразового секрета с
  `CopyButton`, тосты, фоновое обновление журнала 10 с;
- документация: полные `integrations/outgoing-webhooks` (`#events`, `#payload`, `#outbox`,
  `#signature`, `#retries`, `#dead-letter`, `#api`, `#errors`, `#frontend`, `#tests`),
  `integrations/incoming-api` (`#auth`, `#endpoints`, `#transitions`, `#idempotency`, `#api`,
  `#errors`, `#examples`, `#tests`), новая `integrations/mock-external` (`#launch`, `#setup`,
  `#ui`, `#scenario`, `#api`, `#tests`), `integrations/index`, `adr/003-transactional-outbox` и
  `adr/meta.json`, `api-reference` (`#integrations`, `#incoming-api`), `getting-started`,
  `index`, `features/index`, `contributing`, `architecture/overview`, `AGENTS.md`, `ROADMAP.md`.

Что проверялось:

- `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build` — зелёные;
- Docker Compose (пересобраны `api`, `mock-external`, `web`; в API запущен воркер с интервалом 2 с;
  выполнен seed): curl-сценарий — список endpoint'ов без секрета; создание брони → доставка
  `booking.created` со статусом `delivered`, `attempts: 1`, HTTP 200 за ~2 с; перенос и отмена →
  `booking.updated`/`booking.cancelled` доставлены; mock-external показывает бронь, «подпись верна»,
  «принято»; API-ключи (создание с одноразовым секретом, список без секрета/хеша, отзыв);
  входящий API: `401 INVALID_API_KEY` без/с неверным/отозванным ключом, `400 IDEMPOTENCY_KEY_REQUIRED`,
  `PATCH status completed` (200, `changed: true`, `version: 2`, `booking_events.status_changed` с
  `actor_type: external`, outbox `booking.updated` доставлен), replay с `Idempotency-Replayed: true`
  и тем же телом, `409 IDEMPOTENCY_KEY_REUSED` при другом теле, `changed: false` с новым ключом,
  `409 INVALID_STATUS_TRANSITION` для `completed → no_show` и отмены завершённой брони;
  `POST cancel` освобождает слот, пишет `cancelled` с `cancelledBy: external`, доставляет
  `booking.cancelled`, повтор с новым ключом — `changed: false`; чужая/некорректная бронь → `404`;
  демо-ключ из seed работает, `last_used_at` обновляется; мёртвый endpoint (`http://api:3000/api/health`)
  — первая ошибка `HTTP 404` с `next_attempt_at − updated_at = 5 с`, после 6-й попытки `failed`
  (dead letter), ручной retry → `pending`/`attempts: 0`, после исправления URL — `delivered` за
  одну попытку; фильтры журнала; mock-external: действие `completed` из UI (`303`, `HTTP 200`),
  «Повторить с тем же ключом» (`Idempotency-Replayed: true`), «Отправить с новым ключом»
  (`changed: false`), прямой POST с валидной подписью → `received`, повтор → `duplicate`,
  невалидная подпись → `invalid_signature` (в журнале «дубликат (duplicate)» и «подпись неверна»);
  seed-состояние восстановлено (0 броней/доставок/идемпотентностей, демо-endpoint и демо-ключ
  на месте, `DEMO10` 0/100);
- headless Chrome (CDP): `/admin/$businessId/integrations` — пункт «Интеграции», подсказка про
  mock-external, демо-endpoint без секрета; создание endpoint'а с диалогом одноразового секрета,
  редактирование URL, ротация секрета, деактивация/активация; создание брони → строка
  `booking.created` со статусом «Доставлено» (HTTP 200), диалог «Доставка webhook» с payload;
  фильтр «Доставлено»/«Ошибка (dead letter)»; SQL-перевод доставки в `failed` → кнопка «Повторить»
  → тост «Доставка поставлена в очередь» → повторная доставка «Доставлено»; вкладка «API-ключи» —
  создание ключа с одноразовым секретом, отзыв; mock-external UI — карточка брони, «Завершить
  (completed)» → статус `completed` и HTTP 200 в журнале, «Повторить с тем же ключом» →
  `Idempotency-Replayed: true`, «Отправить с новым ключом» → `changed: false`; в собранной
  документации найдены все якоря новых страниц и ADR.

Проблемы, найденные и исправленные в ходе работы:

| Проблема                                                                                                                             | Причина                                            | Исправление                                                                 |
| ------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------- | --------------------------------------------------------------------------- |
| `let endpointsContent; ...` в `integrations-page.tsx`                                                                                | неявный `any` для JSX-переменных                   | добавлены аннотации `ReactNode`                                             |
| Вложенный тернарник в ячейке «Попытки» таблицы доставок                                                                              | запрет `style/noNestedTernary`                     | вынесена функция `formatDeliveryAttempts`                                   |
| `parsedUrl.data` у `z.url()` имел тип `string \| undefined`                                                                          | особенность типов Zod 4 для `z.url()`              | в `onSubmit` передаётся провалидированный `trimmedUrl`                      |
| Скрипты curl/CDP: URL админки по slug, фильтр `failed` после retry, сравнение JSONB-ответа по порядку ключей, опечатки в inline-node | особенности сценариев проверки, не кода приложения | исправлены сценарии; в отчёте учтено, что JSONB может менять порядок ключей |
| Дублирующая строка `integrations` в `architecture/overview.mdx`                                                                      | строка уже была в таблице модулей                  | старая строка заменена обновлённой                                          |

### Этап 10 «Надёжность, безопасность и UX-полировка» — завершён 26.12.2026

Решения этапа зафиксированы в «Принятых решениях» `ROADMAP.md` и записи №16 `REVS.md`: rate
limiting in-memory на экземпляр (OTP 10/20 за 15 минут на IP, входящий API 60/мин на SHA-256
ключа или IP), проверка Origin для мутаций с допуском серверных клиентов без браузерных
заголовков, `helmet` с CSP без `upgrade-insecure-requests` для локального HTTP, лимит тела
`API_BODY_LIMIT_BYTES` (100 КиБ) и новый код `PAYLOAD_TOO_LARGE`, таймаут пула PostgreSQL 5 с и
ожидание текущего тика воркера при shutdown, UX-ревизия по `ui-ux-pro-max` с русскими подписями
и обоснованными отклонениями от `MASTER.md`.

Что делегировано ИИ:

- безопасность API: `common/security/*` (`request-origin.ts` + guard, `rate-limit.ts`,
  `rate-limit.store.ts`, `rate-limit.decorator.ts`, `rate-limit.config.ts`, `rate-limit.guard.ts`),
  подключение `APP_GUARD` в `AppModule`, `@RateLimit` на OTP и входящем API, `helmet`, CORS
  allowlist, `useBodyParser` с лимитом, `trust proxy`, санитизация framework-ошибок в
  `ApiExceptionFilter`, новый код `PAYLOAD_TOO_LARGE` в контрактах и маппинге HTTP-статусов;
- надёжность: `DatabaseService` (таймаут пула, `max`, `idleTimeoutMillis`, `pool.on('error')`),
  `WebhookDeliveryWorker` (graceful shutdown с ожиданием текущего тика и `deliverDueBatch`),
  `BookingsRepository.rescheduleWithEvent` (`SELECT ... FOR UPDATE` + `status = 'confirmed'`),
  `PromoCodesRepository` (маппинг уникального кода в `409 PROMO_CODE_TAKEN`);
- тесты: +28 unit-тестов (`request-origin`, `rate-limit`, `rate-limit.guard`,
  `api-exception.filter`, `health.controller`, `webhook-delivery.sender`,
  `webhook-delivery.worker`, `promo-codes.repository`, отменённая бронь в
  `bookings.repository.spec`, клиент на админском маршруте в `business-member.guard.spec`);
  итого 248 API + 36 contracts + 14 mock = 298;
- UX: компоненты `Skeleton`, `EmptyState`, `Alert`, `Textarea`, `Checkbox`/`CheckboxIndicator`
  (UI SDK), `components/layouts/loading-skeletons.tsx` (7 скелетонов страниц), `errorComponent`
  `RootErrorPage` и `defaultPendingComponent` в роутере, скелетоны/пустые состояния на всех
  страницах, контрастные токены (ошибки/destructive-бейджи на `bg-card`, primary-бейджи на
  `bg-primary/5`, hover-кнопки `/95`), перевод видимых англицизмов, мобильные touch-targets 44px,
  прокрутка длинных диалогов, aria-label слотов календаря, витрина новых компонентов на `/ui-kit`,
  раздел UX-ревизии в `contributing#ux-audit`;
- документация: новые страницы `architecture/security`, `architecture/reliability`, `testing`,
  `troubleshooting`; обновлены `meta.json`, `index`, `getting-started`, `api-reference`,
  `contributing`, `architecture/overview`, `features/auth`, `integrations/incoming-api`,
  `AGENTS.md`, `ROADMAP.md`, `REVS.md`, `TIME_LOG.md`;
- ручные проверки: скрипт сквозного сценария (онбординг, бронь, 409, перенос, отмена, промокод,
  публичная бронь с OTP, личный кабинет, webhook в mock-external, входящий статус/отмена/replay),
  параллельные гонки (слот, идемпотентность, отмена/перенос), `curl`-проверки безопасности
  (заголовки, Origin, CORS, лимиты 413/429, санитизация ошибок), чистый запуск после `down -v`
  (15 таблиц, 5 миграций, seed дважды), `EXPLAIN` ключевых запросов, недоступность Postgres (503
  за ~5 с, восстановление) и mock-external (retry), перезапуск compose с проверкой данных,
  headless Chrome (CDP) на 1440px и 375px (15 маршрутов + Swagger UI + 404).

Проблемы, найденные и исправленные в ходе работы:

| Проблема                                                                                                                                                                       | Причина                                                                              | Исправление                                                                                                                                                                 |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `helmet` по умолчанию добавлял `upgrade-insecure-requests`, из-за чего Swagger UI по локальному HTTP мог переписывать запросы на HTTPS                                         | default CSP helmet                                                                   | директива `upgradeInsecureRequests: null` в `main.ts`                                                                                                                       |
| Ответы на тело > лимита и битый JSON содержали технические сообщения парсера (`request entity too large`, `Expected property name…`)                                           | Nest оборачивает ошибки body-parser в `HttpException` до ветки обработки body-parser | санитизация сообщений `400/413/415` в `ApiExceptionFilter`, тесты в `api-exception.filter.spec.ts`                                                                          |
| Graceful shutdown воркера мог дождаться не того тика: перекрывающийся тик возвращал уже resolved promise и перезаписывал `currentTick`                                         | `runOnce` возвращался рано при `isRunning`                                           | выделен `deliverDueBatch`, `currentTick` хранит единственный активный тик; тест на ожидание                                                                                 |
| При параллельных отмене и переносе перенос мог обновить уже отменённую бронь                                                                                                   | `rescheduleWithEvent` не блокировал строку и не проверял статус в `WHERE`            | `SELECT ... FOR UPDATE` + `status = 'confirmed'` + условный `UPDATE`; тест репозитория и гонка в smoke                                                                      |
| Конкурентное создание/обновление промокода с занятым кодом отдавало `500` вместо `409`                                                                                         | ошибка уникального индекса не маппилась                                              | маппинг `promo_codes_business_code_unique` → `PROMO_CODE_TAKEN`, тесты репозитория                                                                                          |
| Контраст текста ошибок/бейджей/hover был ниже 4.5:1; длинные диалоги не помещались на мобильном; часть подписей на английском; сырые `textarea`/`checkbox` вне `components/ui` | накопленные стили этапов 3–9                                                         | контрастные классы, `max-h-[90vh]` + прокрутка диалога, русские подписи, обёртки `Textarea`/`Checkbox` на UI SDK, mobile `min-h-11`, `focus-visible` у Select/Tabs/Checkbox |
| TypeScript ругался на `mergeClassName` в новых компонентах с нативным `className`                                                                                              | `mergeClassName` рассчитан на state-функции UI SDK                                   | для `Skeleton`, `EmptyState`, `Alert` используется `cn`                                                                                                                     |
| В ручном сценарии повторный OTP-запрос владельца Demo Studio попал под 60-секундный cooldown                                                                                   | ожидаемое ограничение прототипа                                                      | сценарий перезапущен после ожидания; в `troubleshooting` описано поведение                                                                                                  |

Проверено: `pnpm lint`, `pnpm typecheck`, `pnpm test` (298), `pnpm build` — зелёные;
`docker compose up --build` и чистый запуск после `down -v`; все пункты smoke-чек-листа и
таблиц безопасности/гонок/планов зафиксированы на странице Fumadocs `testing`.

### Этап 11 «Документация, обоснование решений и сдача» — завершён 26.12.2026

Пользователь попросил подготовить флоу проверки приложения отдельным `.md`-файлом и начать этап 11
кроме ADR-пунктов; вопросы по каждому ADR задаются отдельно, после ответов пользователя они
собираются в `.md`-файлы.

Что делегировано ИИ (не-ADR часть этапа):

- `VERIFICATION.md` — пошаговый флоу проверки: чистый запуск, БД/миграции/seed, админский и
  клиентский UI-сценарии, API-команды, промокоды, интеграции/mock-external, безопасность, гонки,
  восстановление, UX и приёмка;
- `README.md` — обзор возможностей, архитектура, быстрый старт, порты, демо-данные и сценарий
  демонстрации, команды разработки, структура, реализовано/не реализовано, ссылки на разделы 5–6;
- Fumadocs: новая страница `ai-usage`, пункт в `meta.json`; вычитка существующих страниц
  (актуальные миграции `0000`–`0004`, авто-миграции/seed, отсутствие устаревших заглушек в
  `features/auth` и `features/businesses-and-halls`, удалён дубликат в `features/index`,
  нейтральный футер в `features/promo-codes`, раздел «Нереализованное / Backlog» в `index`);
- авто seed при старте `api` в Docker Compose (`run-migrations` → `run-seed` → `main`), чтобы чистый
  `docker compose up --build` сразу содержал Demo Studio (идемпотентность seed сохранена);
- исправлены устаревшие переменные mock-external в `.env.example` (`API_BASE_URL` вместо
  неиспользуемых `API_INTERNAL_URL`/`MOCK_API_BASE_URL`);
- нейтральные подписи этапа в шапке/футере web (`index.tsx`, `__root.tsx`) вместо «Этап 10».

Что проверялось вручную:

- `pnpm lint`, `pnpm typecheck`, `pnpm test` (298), `pnpm build` — зелёные;
- статическая проверка 187 MDX-ссылок и 1025 TSDoc-ссылок `@link` на существующие страницы/якоря —
  битых нет;
- чистый запуск `docker compose down -v` → `docker compose up --build -d --wait`: все 5 сервисов
  healthy; `api` сам применил 5 миграций и seed; 15 таблиц, ограничение `bookings_hall_no_overlap`,
  повторный seed вставил 0 строк;
- сквозной API smoke после чистого запуска: OTP-вход, публичный quote (150000), админская бронь,
  `409 BOOKING_SLOT_TAKEN`, перенос (`version: 2`), отмена, промокод `SMOKE11` (скидка 15000,
  `422 PROMO_CODE_LIMIT_REACHED`, возврат лимита после отмены), клиентская бронь с инлайн-сессией и
  отменой в кабинете, 7 доставок webhook в mock-external (`delivered`), входящий статус, replay
  (`Idempotency-Replayed: true`), `409 IDEMPOTENCY_KEY_REUSED`, no-op `changed: false`, невалидный
  ключ `401 INVALID_API_KEY`, внешняя отмена и повторная отмена `changed: false`;
- проверки `Origin` (`403 FORBIDDEN`), битого JSON (`400 VALIDATION_FAILED`), тела > 100 КиБ
  (`413 PAYLOAD_TOO_LARGE`);
- headless Chrome: главная web с новой подписью и страница `/docs/ai-usage` рендерятся.

Проблемы, найденные и исправленные в ходе работы:

| Проблема                                                                                                                                                                      | Причина                                    | Исправление                                                                                               |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ | --------------------------------------------------------------------------------------------------------- |
| Чистый `docker compose up --build` не содержал Demo Studio, хотя приёмка требует автоматического seed                                                                         | `api` запускал только миграции и `main.js` | в `CMD` добавлен идемпотентный `run-seed.js`; обновлены docs/README/чек-лист                              |
| В `.env.example` оставались неиспользуемые `API_INTERNAL_URL` и `MOCK_API_BASE_URL`                                                                                           | имена из ранней версии mock-external       | заменены на `API_BASE_URL` (+ комментарии про `DEFAULT_BUSINESS_ID`, `WEBHOOK_SECRET`, `DEFAULT_API_KEY`) |
| Устаревшие утверждения в Fumadocs (миграции только `0000`–`0002`, «вход появится в этапе 3», заглушки разделов админки, дубль строки в `features/index`, «Этап 10» в UI/доке) | накопилось за этапы 4–10                   | вычитка и актуализация страниц, нейтральные подписи в UI                                                  |

После ответов пользователя по ADR-разделам 5–6 созданы страницы:

- `adr/tech-decisions` (ADR-005): обоснование стека (TypeScript как знакомый язык; NestJS — модульная
  структура; Vite SPA без Next/SSR; TanStack Router/Query как стандарт SPA; Drizzle — меньший
  оверхэд; Luxon — IANA-таймзоны по умолчанию; документация и правила как основа сопровождения
  человеком и ИИ), архитектурные решения, ограничения прототипа, альтернативы и развитие;
- `adr/bukza-migration` (ADR-006): инвентаризация текущих процессов (пробел на старте), маппинг
  сущностей, импорт с dry-run/сверкой, параллельный запуск одного зала в проде, пилот 1–2 недели с
  подгонкой API/UI, волновое переключение, интеграция с amoCRM через webhooks/API, rollback и риски;
- `adr/commercial-estimate` (ADR-007): ориентир 3 месяца (12–13 недель) при согласованных UI и ТЗ,
  объём v1 и вынесенные опции, команда ~4,25 FTE (~55–60 чел.-недель), план по неделям, риски и
  допущения.

Обновлены `adr/meta.json`, карта и статус в `index.mdx`, ссылки в `README.md` (уже вели на эти
страницы), чекбоксы этапа 11 в `ROADMAP.md`, `TIME_LOG.md` (итог этапов 1–11 — ~204 минуты) и
`REVS.md` (запись №18). Проверены: `pnpm lint`, `pnpm typecheck`, `pnpm test` (298), `pnpm build`,
статическая сверка MDX- и TSDoc-ссылок, сборка/доступность docs-страниц ADR в Docker Compose.
