import { createFileRoute, Link } from '@tanstack/react-router';
import { BookOpen, Layers, Palette } from 'lucide-react';
import { buttonClassName } from '../components/ui';

const docsUrl = 'http://localhost:3002/docs';

const stageHighlights = [
  {
    icon: Layers,
    title: 'Монорепозиторий',
    description:
      'NestJS API с Drizzle и PostgreSQL, Vite SPA на TanStack Router и Query, Fumadocs и mock-сервис внешней системы в одном pnpm workspace.',
  },
  {
    icon: Palette,
    title: 'Дизайн-система',
    description:
      'Tailwind CSS с токенами из design-system/hall-booking/MASTER.md и доступные компоненты components/ui на поведениях UI SDK.',
  },
  {
    icon: BookOpen,
    title: 'Документация и правила',
    description:
      'Fumadocs на /docs, TSDoc с ссылками на разделы документации, правило запрета вложенных тернарных операторов и unit-тесты доменной логики.',
  },
];

function HomePage() {
  return (
    <div className="flex flex-col gap-2xl">
      <section className="rounded-card border border-border bg-card p-lg shadow-sm md:p-3xl">
        <p className="text-sm font-semibold tracking-wide text-primary uppercase">
          Этап 3 — вход по телефону
        </p>
        <h1 className="mt-md max-w-3xl text-3xl leading-tight font-bold text-foreground md:text-5xl">
          Онлайн-бронирование и управление арендой залов
        </h1>
        <p className="mt-md max-w-2xl text-base leading-relaxed text-muted-foreground md:text-lg">
          Прототип SaaS-платформы для сервисного бизнеса: единый календарь всех залов, гибкие
          тарифы, самостоятельное бронирование клиентом, промокоды и двусторонние интеграции. Уже
          работает вход по номеру телефона с тестовым кодом 0000.
        </p>
        <div className="mt-xl flex flex-wrap gap-md">
          <Link to="/login" className={buttonClassName()}>
            Войти по телефону
          </Link>
          <Link to="/ui-kit" className={buttonClassName({ variant: 'secondary' })}>
            Открыть UI-кит
          </Link>
          <a
            href={docsUrl}
            target="_blank"
            rel="noreferrer"
            className={buttonClassName({ variant: 'secondary' })}
          >
            Документация
          </a>
        </div>
      </section>

      <section aria-label="Что готово на этапе 1" className="grid gap-lg md:grid-cols-3">
        {stageHighlights.map((highlight) => (
          <article
            key={highlight.title}
            className="rounded-card border border-border bg-card p-lg shadow-sm"
          >
            <span className="inline-flex size-10 items-center justify-center rounded-control bg-muted text-primary">
              <highlight.icon aria-hidden="true" className="size-5" />
            </span>
            <h2 className="mt-md text-lg font-semibold text-foreground">{highlight.title}</h2>
            <p className="mt-sm text-sm leading-relaxed text-muted-foreground">
              {highlight.description}
            </p>
          </article>
        ))}
      </section>
    </div>
  );
}

/**
 * Home route of the SPA. It summarises the current stage and links to the UI kit and docs.
 *
 * @remarks See {@link http://localhost:3002/docs/getting-started | Getting started}.
 */
export const Route = createFileRoute('/')({
  component: HomePage,
});
