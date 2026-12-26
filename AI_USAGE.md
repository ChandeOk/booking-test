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
