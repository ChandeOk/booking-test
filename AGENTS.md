# AGENTS.md — правила работы в репозитории Hall Booking

Репозиторий: прототип SaaS-платформы бронирования и управления арендой залов (тестовое задание,
описание — `DESC.md`, план — `ROADMAP.md`). Документация продукта — Fumadocs в `apps/docs`
(http://localhost:3002/docs).

## Карта репозитория

| Путь                                   | Что это                                                                                                          |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `ROADMAP.md`                           | план из 11 этапов; чекбоксы этапов и шагов — единственный трекер прогресса                                       |
| `VERIFICATION.md`                      | пошаговый флоу проверки приложения: чистый запуск, UI/API-сценарии, негативные проверки, гонки, UX               |
| `LOCAL_RUN.md`                         | простые команды локального запуска и перезапуска с нуля для Linux (проверено), Windows и macOS                   |
| `README.md`                            | обзор продукта, быстрый старт, демо-данные, структура, реализовано/не реализовано, ссылки на разделы 5–6         |
| `REVS.md`                              | мини-чейнджлог правок, которые пользователь озвучил в рамках текущей сессии; пополняется по ходу работы          |
| `DESC.md`                              | исходное описание требований заказчика                                                                           |
| `AGENTS.md`                            | этот файл: обязательные правила                                                                                  |
| `apps/api`                             | NestJS 12 (Express), Drizzle ORM, PostgreSQL, Zod, Vitest; префикс `/api`                                        |
| `apps/web`                             | Vite SPA: React 19, TanStack Router (file-based), TanStack Query, Tailwind CSS 4, UI SDK                         |
| `apps/docs`                            | Fumadocs 17 на Next.js 16, контент — `apps/docs/content/docs` (включая `testing`, `troubleshooting`, `ai-usage`) |
| `apps/mock-external`                   | NestJS-имитация внешней системы (интеграции этапа 9)                                                             |
| `packages/contracts`                   | общие Zod-схемы и типы (`@booking/contracts`)                                                                    |
| `design-system/hall-booking/MASTER.md` | дизайн-система от `ui-ux-pro-max`: токены, палитра, типографика, UX-чек-лист                                     |
| `.agents/skills`, `.opencode/skills`   | проектные скиллы агента (см. ниже)                                                                               |
| `skills-lock.json`                     | зафиксированные источники скиллов, установленных через `skills` CLI                                              |

Порты локально: web — 3001, api — 3000, docs — 3002, mock-external — 3003, postgres — 5432.

## Скиллы (обязательны к использованию)

| Скилл                         | Источник / расположение                                                   | Когда использовать                                          |
| ----------------------------- | ------------------------------------------------------------------------- | ----------------------------------------------------------- |
| `tanstack-router`             | `tanstack-skills/tanstack-skills` → `.agents/skills/tanstack-router`      | маршруты, search params, `beforeLoad`-guards, lazy-маршруты |
| `tanstack-query`              | `tanstack-skills/tanstack-skills` → `.agents/skills/tanstack-query`       | query-ключи, мутации, инвалидация, кэш                      |
| `vercel-react-best-practices` | `vercel-labs/agent-skills` → `.agents/skills/vercel-react-best-practices` | React latest: хуки, рендер, производительность              |
| `vercel-composition-patterns` | `vercel-labs/agent-skills` → `.agents/skills/vercel-composition-patterns` | композиция компонентов, React 19 API                        |
| `ui-sdk`                      | `vercel-labs/ui` → `.agents/skills/ui-sdk`                                | компоненты и поведения `@ui-sdk/core` + `@ui-sdk/react`     |
| `ui-ux-pro-max`               | `ui-ux-pro-max-cli` → `.opencode/skills/ui-ux-pro-max`                    | дизайн-система, палитра, типографика, UX-ревью              |

- Два скилла Vercel по React вместе закрывают требование «React (latest)».
- **Перед работой над web-этапами агент обязан опираться на `tanstack-router` и `tanstack-query`;
  UI-задачи и UX-аудит — на `ui-sdk` и `ui-ux-pro-max`.**
- Перед использованием UI SDK прочитать `node_modules/@ui-sdk/react/docs/llms.txt` и страницу
  нужного компонента (`docs/components/<name>.md`).
- Скиллы установлены через `pnpm dlx skills@latest add … -a opencode -p --copy -y` и
  `pnpm dlx ui-ux-pro-max-cli init --ai opencode`. В `.opencode/skills` оставлен только
  `ui-ux-pro-max` (лишние шаблоны баннеров/слайдов удалены).
- Обновление скиллов: `pnpm dlx skills@latest check` / `update`; источник и версия — в
  `skills-lock.json`.

## Обязательные правила кода

1. **Без вложенных тернарных операторов.** Вложенные `?:` запрещены. Используйте `if/else`,
   `switch`, ранние возвраты или функции-мапперы. Контроль — Biome `style/noNestedTernary` (`error`)
   и `pnpm lint`.
2. **Документация Fumadocs.** Каждый этап ROADMAP отражается страницей/разделом в
   `apps/docs/content/docs` в том же этапе, что и код. Этап без страницы документации не считается
   завершённым.
3. **TSDoc со ссылкой на доку.** Каждая функция, метод и React-хук аннотируются TSDoc (`summary`,
   `@param`, `@returns`, `@throws`, `@remarks`) и содержат
   `{@link http://localhost:3002/docs/<раздел>/<страница>#<anchor> | Текст}`.
   Базовый URL — `http://localhost:3002/docs`; якоря для TSDoc-ссылок задаются явно:
   `## Заголовок [#anchor-id]`.
4. **Тесты на логику бронирования и пересечений.** Доменная логика выносится в чистые функции и
   покрывается unit-тестами Vitest (`apps/api`): бронирование и пересечения, доступность слотов,
   расчёт стоимости, скидки, OTP, идемпотентность.
5. **Понятные имена переменных.** Только доменные имена: `bookingStartsAt`, `hallWorkingHours`,
   `pricingRule`, `promoCode`, `webhookDelivery`, `clientPhone`. Запрещены `data`, `item`, `obj`,
   `temp`, `val`, `arr`, `res` (исключение — `item` в публичных API UI SDK). Булевы — с `is/has/can`,
   функции — с глаголом, коллекции — во множественном числе.

Дополнительно:

- strict TypeScript, без `any`, c `noUncheckedIndexedAccess`; не включайте вложенные тернарники
  ни в `.ts`, ни в `.tsx`, ни в конфигах.
- внешние входы (тела запросов, query, webhook payloads, env) валидируются Zod-схемами из
  `packages/contracts` или локальными env-схемами приложения; в контроллерах используется
  встроенный `StandardSchemaValidationPipe` из `@nestjs/common` 12 — схема прикрепляется через
  `@Body({ schema })`, `@Query({ schema })`, `@Param({ schema })` (собственный `ZodValidationPipe`
  не пишем; актуальная документация — https://docs.nestjs.com/application/validation);
- тенантные запросы скоупятся по `business_id` и проверяют membership (`BusinessMemberGuard`, этап 3);
- код, имена, TSDoc и комментарии — на английском; UI и документация — на русском;
- комментарии — только о причинах, обходах и trade-off (1–2 строки), не пересказывайте код;
- `style/useImportType` в Biome отключён: классы, которые NestJS подставляет через DI, должны
  импортироваться как значения (`import { DatabaseService } from ...`), иначе `design:paramtypes`
  получает `Function`;
- входные DTO в контрактах — `z.object()`: неизвестные ключи вырезаются (решение этапа 2); `z.strictObject()` —
  только там, где лишние поля должны отклоняться явно; для `@Param`/`@Query` — `z.coerce.*`;
- API-соглашения (валидация `StandardSchemaValidationPipe`, конверт ошибок `{ code, message, details?, requestId }`,
  `DomainError` + `HTTP_STATUS_BY_ERROR_CODE`, `X-Request-Id`, OpenAPI `/api/docs` и `/api/openapi.json` вне
  production, tenant-scope, время через Luxon, доступ: глобальный `AuthGuard` + `@Public()` для открытых
  маршрутов, `@CurrentUser()`, `@UseGuards(AuthGuard, BusinessMemberGuard)` для `:businessId`) — см. `/docs/api-reference`,
  `/docs/contributing#api-conventions` и `/docs/features/auth#guards`;
- опирайтесь на актуальную документацию, а не на память: перед выбором API сверяйтесь с официальными
  доками и установленными пакетами (`node_modules/**/docs`, `.d.ts`) — NestJS (включая
  StandardSchemaValidationPipe и Swagger 12), TanStack Router/Query, UI SDK (`docs/llms.txt`
  пакета), Fumadocs, Drizzle, Zod; при расхождении памяти и документации верна документация;
- коммиты — Conventional Commits, один коммит на завершённый этап.

### Глоссарий

`business` — компания-арендодатель (тенант); `hall` — зал; `slot` — интервал времени зала;
`booking` — бронирование `[startsAt, endsAt)`; `pricingRule` — тарифное правило (зал, день недели,
время суток, порог длительности, ставка); `promoCode` — промокод; `webhookDelivery` — запись
журнала исходящей доставки; `businessMember` — участник бизнеса (`owner`, `admin`).

### Дефолты бизнеса (этапы 2–4)

Таймзона `Europe/Moscow`, валюта RUB (суммы в копейках), телефон +7, рабочие дни 10:00–22:00,
базовый тариф 1500 ₽/час (seed и подсказки онбординга).

## TSDoc: шаблон и карта документации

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

| Модуль / файл                                                                                                                           | Страница документации                                                                                                                                        |
| --------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `apps/api/src/config/env.ts`                                                                                                            | `/docs/getting-started#environment`                                                                                                                          |
| `apps/api/src/health/*`, `packages/contracts/src/health.ts`                                                                             | `/docs/getting-started#health-check`                                                                                                                         |
| `apps/api/src/database/*`, `apps/api/src/database/schema/*`                                                                             | `/docs/getting-started#database`, `/docs/architecture/domain-model`, `/docs/adr/002-time-handling`                                                           |
| `apps/api/src/database/seed.ts`                                                                                                         | `/docs/getting-started#demo-data`                                                                                                                            |
| `apps/api/src/common/errors/*`                                                                                                          | `/docs/api-reference#errors`                                                                                                                                 |
| `apps/api/src/common/validation/*`                                                                                                      | `/docs/api-reference#validation`                                                                                                                             |
| `apps/api/src/common/http/*`                                                                                                            | `/docs/api-reference#request-id`                                                                                                                             |
| `apps/api/src/common/openapi/*`                                                                                                         | `/docs/api-reference#openapi`                                                                                                                                |
| `apps/api/src/common/tenant/*`, `apps/api/src/modules/businesses/*`                                                                     | `/docs/architecture/multi-tenancy#tenant-scope`                                                                                                              |
| `apps/api/src/common/time/*`                                                                                                            | `/docs/adr/002-time-handling`                                                                                                                                |
| `packages/contracts/src/*`                                                                                                              | `/docs/api-reference#contracts`, `/docs/architecture/domain-model`                                                                                           |
| `apps/api/src/modules/promo-codes/*`, `packages/contracts/src/promo.ts`                                                                 | `/docs/features/promo-codes` (`#model`, `#discount-types`, `#eligibility`, `#booking`, `#limits`, `#reschedule`, `#release`, `#api`, `#errors`, `#frontend`) |
| `apps/api/src/modules/integrations/*`, `packages/contracts/src/integration.ts`                                                          | `/docs/integrations/outgoing-webhooks`, `/docs/integrations/incoming-api`, `/docs/adr/003-transactional-outbox`                                              |
| `apps/mock-external/**`                                                                                                                 | `/docs/integrations/mock-external`, `/docs/getting-started#mock-external`                                                                                    |
| `apps/api/src/common/security/*`, `apps/api/src/main.ts` (helmet, CORS, body limit)                                                     | `/docs/architecture/security` (`#auth`, `#origin-check`, `#rate-limiting`, `#headers`, `#validation`, `#tenant-isolation`, `#limitations`)                   |
| `apps/api/src/database/database.service.ts`, `apps/api/src/modules/integrations/webhook-delivery.worker.ts`, транзакционные репозитории | `/docs/architecture/reliability` (`#transactions`, `#integrity`, `#outbox`, `#indexes`, `#races`, `#health`, `#shutdown`, `#observability`)                  |
| `apps/web/src/components/layouts/loading-skeletons.tsx`, `components/ui/{skeleton,empty-state}`, `routes/__root.tsx`                    | `/docs/contributing#ux-audit`, `/docs/contributing#tailwind-and-ui-sdk`                                                                                      |
| Тесты и ручные проверки                                                                                                                 | `/docs/testing` (`#unit`, `#manual`, `#smoke`, `#races`, `#plans`, `#seed`)                                                                                  |
| `apps/web/src/components/ui/**`                                                                                                         | `/docs/contributing#tailwind-and-ui-sdk`                                                                                                                     |
| `apps/web/src/lib/*`, `apps/web/src/router.tsx`, `apps/web/src/routes/*`                                                                | `/docs/contributing#frontend-conventions`                                                                                                                    |

Полная версия правил и примеров — страница `contributing`:
http://localhost:3002/docs/contributing (исходник — `apps/docs/content/docs/contributing.mdx`).

## Tailwind и UI SDK (кратко)

- Токены — в `@theme` файла `apps/web/src/styles/global.css`, источник — `design-system/hall-booking/MASTER.md`
  (Minimalism & Swiss Style: primary `#2563EB`, accent `#EA580C`, фон `#F8FAFC`, шрифт Plus Jakarta Sans).
- В глобальном CSS порядок обязателен: `@import "@ui-sdk/core/layer.css";` выше `@import "tailwindcss";`.
- Базовые компоненты — `apps/web/src/components/ui` (Button, Field/Input, Dialog, Popover, Select, Combobox,
  Tabs, Toast, Tooltip). Страницы импортируют только из `components/ui`, не из `@ui-sdk/react/*`.
- Стили состояний — по data-атрибутам (`data-open`, `data-selected`, `data-highlighted`,
  `data-placeholder`, `data-disabled`, `data-starting-style`, `data-ending-style`).
- `className` у частей UI SDK может быть функцией состояния — для слияния классов используйте
  `mergeClassName` из `apps/web/src/lib/cn.ts`.
- Иконки — `lucide-react`, без эмодзи. Анимации 150–250 мс, уважать `prefers-reduced-motion`.
- Витрина компонентов — маршрут `/ui-kit`; новые обёртки добавляйте туда же.
- Решения: `apps/docs/content/docs/adr/004-tailwind-and-ui-sdk.mdx`.

## Workflow этапа

1. Открыть `ROADMAP.md`, убедиться, что предыдущие этапы отмечены.
2. Реализовать шаги этапа, соблюдая правила и используя скиллы.
3. Написать/обновить unit-тесты доменной логики.
4. Добавить/обновить страницы Fumadocs и TSDoc-ссылки (`@link`).
5. Проверить: `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`,
   `docker compose up -d --build` и ручной сценарий этапа.
6. Отметить шаги и «Этап N завершён» в `ROADMAP.md`, обновить `TIME_LOG.md` / `AI_USAGE.md`,
   сделать коммит этапа (`feat(stage-N): …`).
7. Если пользователь вносил правки или уточнения в рамках сессии — каждая зафиксирована
   отдельной записью в `REVS.md` (мини-чейнджлог, только текущая сессия; формат — в самом файле).

## Команды

| Команда                                                 | Действие                                            |
| ------------------------------------------------------- | --------------------------------------------------- |
| `docker compose up --build`                             | поднять postgres + api + web + docs + mock-external |
| `docker compose down -v`                                | остановить и сбросить данные                        |
| `pnpm install`                                          | установить зависимости (pnpm 12.31)                 |
| `pnpm lint` / `pnpm lint:fix` / `pnpm format`           | Biome                                               |
| `pnpm typecheck`                                        | `tsc --noEmit` во всех пакетах                      |
| `pnpm test`                                             | Vitest во всех пакетах                              |
| `pnpm build`                                            | сборка contracts → api → web/docs/mock              |
| `pnpm db:migrate` / `pnpm db:seed` / `pnpm db:generate` | миграции и seed `apps/api`                          |
| `pnpm --filter @booking/<app> dev`                      | запуск приложения в watch-режиме (нужен Postgres)   |
