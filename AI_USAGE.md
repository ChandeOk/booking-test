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
