import Link from 'next/link';

/**
 * Landing page of the documentation site: links to the docs and the web app.
 *
 * @remarks See {@link http://localhost:3002/docs/getting-started | Getting started}.
 */
export default function HomePage() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
      <p className="mb-3 text-sm font-semibold tracking-wide text-fd-primary uppercase">
        Hall Booking
      </p>
      <h1 className="mb-4 max-w-2xl text-3xl font-bold md:text-5xl">
        Документация платформы бронирования залов
      </h1>
      <p className="mb-8 max-w-xl text-base text-fd-muted-foreground">
        Архитектура, доменная модель, правила разработки, обзоры этапов и инструкции по запуску
        прототипа.
      </p>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <Link
          href="/docs"
          className="rounded-lg bg-fd-primary px-5 py-2.5 text-sm font-semibold text-fd-primary-foreground"
        >
          Открыть документацию
        </Link>
        <Link
          href="/docs/getting-started"
          className="rounded-lg border border-fd-border px-5 py-2.5 text-sm font-semibold"
        >
          Быстрый старт
        </Link>
      </div>
    </div>
  );
}
