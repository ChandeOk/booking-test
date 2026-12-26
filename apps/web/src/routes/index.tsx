import { createFileRoute, Link } from '@tanstack/react-router';
import { CalendarDays, ReceiptText, ShieldCheck } from 'lucide-react';
import { buttonClassName } from '../components/ui';

const docsUrl = 'http://localhost:3002/docs';

const stageHighlights = [
  {
    icon: CalendarDays,
    title: 'Календарь и бронирования',
    description:
      'Единый календарь всех залов, свободные слоты, создание, перенос и отмена броней с защитой от пересечений на уровне приложения и базы данных.',
  },
  {
    icon: ReceiptText,
    title: 'Тарифы, промокоды и клиенты',
    description:
      'Гибкие правила стоимости по дням, часам и длительности, скидки с лимитами, публичная страница бизнеса и личный кабинет клиента.',
  },
  {
    icon: ShieldCheck,
    title: 'Интеграции и надёжность',
    description:
      'Подписанные вебхуки с повторными попытками, входящий API с ключами доступа и защитой от дублей, ограничение частоты запросов и проверенная изоляция данных.',
  },
];

function HomePage() {
  return (
    <div className="flex flex-col gap-2xl">
      <section className="rounded-card border border-border bg-card p-lg shadow-sm md:p-3xl">
        <p className="text-sm font-semibold tracking-wide text-primary uppercase">
          Этап 10 — безопасность, надёжность и удобство
        </p>
        <h1 className="mt-md max-w-3xl text-3xl leading-tight font-bold text-foreground md:text-5xl">
          Онлайн-бронирование и управление арендой залов
        </h1>
        <p className="mt-md max-w-2xl text-base leading-relaxed text-muted-foreground md:text-lg">
          Прототип облачной платформы для сервисного бизнеса: единый календарь всех залов, гибкие
          тарифы, самостоятельное бронирование клиентом, промокоды и двусторонний обмен событиями.
          Вход по номеру телефона с тестовым кодом 0000, защищённые сессии и проверенные негативные
          сценарии доступа.
        </p>
        <div className="mt-xl flex flex-wrap gap-md">
          <Link to="/login" className={buttonClassName()}>
            Войти по телефону
          </Link>
          <Link to="/ui-kit" className={buttonClassName({ variant: 'secondary' })}>
            Витрина компонентов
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

      <section aria-label="Возможности прототипа" className="grid gap-lg md:grid-cols-3">
        {stageHighlights.map((highlight) => (
          <article
            key={highlight.title}
            className="rounded-card border border-border bg-card p-lg shadow-sm"
          >
            <span className="inline-flex size-10 items-center justify-center rounded-control bg-primary/5 text-primary">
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
 * Home route of the SPA. It summarises the current stage and links to the component showcase and docs.
 *
 * @remarks See {@link http://localhost:3002/docs/getting-started | Getting started}.
 */
export const Route = createFileRoute('/')({
  component: HomePage,
});
