import {
  type Business,
  businessSlugSchema,
  createDefaultHallSchedule,
  DEFAULT_BASE_HOURLY_RATE,
  generateBusinessSlugFromName,
  type HallSchedule,
  hallScheduleSchema,
} from '@booking/contracts';
import { createFileRoute, Link, redirect } from '@tanstack/react-router';
import { Check, CheckCircle2 } from 'lucide-react';
import { type FormEvent, type ReactNode, useState } from 'react';
import {
  Button,
  buttonClassName,
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
  Input,
} from '../components/ui';
import { sessionQueryOptions } from '../features/auth/session';
import { UserMenu } from '../features/auth/user-menu';
import { useCreateBusiness, useSlugAvailability } from '../features/businesses/api';
import { getBusinessErrorMessage } from '../features/businesses/business-error-messages';
import { CopyButton } from '../features/businesses/copy-button';
import { buildPublicBookingUrl } from '../features/businesses/public-url';
import { getSlugValidationMessage } from '../features/businesses/slug-validation-messages';
import { getHallErrorMessage } from '../features/halls/hall-error-messages';
import { useCreateHall, useSaveSchedule } from '../features/halls/queries';
import { ScheduleEditor } from '../features/halls/schedule-editor';
import { formatMinuteOfDay, WEEKDAY_NAMES } from '../features/halls/schedule-time';
import { ApiRequestError } from '../lib/api-client';
import {
  formatKopecksAsRubles,
  formatKopecksAsRublesInput,
  parseRublesToKopecks,
} from '../lib/money';

const ONBOARDING_STEPS = [
  { id: 'business', title: 'Бизнес', description: 'Название и slug' },
  { id: 'hall', title: 'Первый зал', description: 'Название и вместимость' },
  { id: 'schedule', title: 'Расписание', description: 'Дни и часы работы' },
  { id: 'pricing', title: 'Базовый тариф', description: 'Ставка за час' },
  { id: 'done', title: 'Готово', description: 'Бизнес готов' },
] as const;

type OnboardingStepId = (typeof ONBOARDING_STEPS)[number]['id'];

interface BusinessFieldErrors {
  name?: string;
  slug?: string;
}

interface HallFieldErrors {
  name?: string;
  description?: string;
  capacity?: string;
}

function parseCapacityInput(rawCapacity: string): { capacity: number | null; error?: string } {
  if (rawCapacity.trim() === '') {
    return { capacity: null };
  }
  const capacityNumber = Number(rawCapacity.trim());
  if (!Number.isInteger(capacityNumber) || capacityNumber < 1 || capacityNumber > 10_000) {
    return { capacity: null, error: 'Вместимость — целое число от 1 до 10 000.' };
  }
  return { capacity: capacityNumber };
}

function describeScheduleSummary(schedule: HallSchedule): string {
  const workingDays = [...schedule.days]
    .filter((scheduleDay) => scheduleDay.isWorking)
    .sort((leftDay, rightDay) => leftDay.dayOfWeek - rightDay.dayOfWeek);
  const firstWorkingDay = workingDays[0];
  if (firstWorkingDay === undefined) {
    return 'все дни нерабочие — расписание можно изменить позже';
  }
  const daysLabel =
    workingDays.length === 7
      ? 'ежедневно'
      : workingDays
          .map(
            (scheduleDay) => WEEKDAY_NAMES[scheduleDay.dayOfWeek] ?? String(scheduleDay.dayOfWeek),
          )
          .join(', ');
  const areHoursIdentical = workingDays.every(
    (scheduleDay) =>
      scheduleDay.opensAtMinute === firstWorkingDay.opensAtMinute &&
      scheduleDay.closesAtMinute === firstWorkingDay.closesAtMinute,
  );
  if (!areHoursIdentical) {
    return `${daysLabel}; время по дням — в расписании`;
  }
  return `${daysLabel}, ${formatMinuteOfDay(firstWorkingDay.opensAtMinute)}–${formatMinuteOfDay(
    firstWorkingDay.closesAtMinute,
  )}`;
}

function OnboardingPage() {
  const { authSession } = Route.useRouteContext();
  const [stepId, setStepId] = useState<OnboardingStepId>('business');

  const [businessName, setBusinessName] = useState('');
  const [slugText, setSlugText] = useState('');
  const [hasEditedSlug, setHasEditedSlug] = useState(false);
  const [createdBusiness, setCreatedBusiness] = useState<Business | null>(null);
  const [businessFieldErrors, setBusinessFieldErrors] = useState<BusinessFieldErrors>({});

  const [hallName, setHallName] = useState('');
  const [hallDescription, setHallDescription] = useState('');
  const [hallCapacity, setHallCapacity] = useState('');
  const [hallFieldErrors, setHallFieldErrors] = useState<HallFieldErrors>({});

  const [schedule, setSchedule] = useState<HallSchedule>(() => createDefaultHallSchedule());
  const [isTimeTextValid, setIsTimeTextValid] = useState(true);

  const [baseHourlyRateRubles, setBaseHourlyRateRubles] = useState(
    formatKopecksAsRublesInput(DEFAULT_BASE_HOURLY_RATE),
  );
  const [rateError, setRateError] = useState<string | null>(null);
  const [createdHallId, setCreatedHallId] = useState<string | null>(null);

  const [stepError, setStepError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const createBusinessMutation = useCreateBusiness();
  const activeBusinessId = createdBusiness?.id ?? '';
  const createHallMutation = useCreateHall(activeBusinessId);
  const saveScheduleMutation = useSaveSchedule(activeBusinessId);

  const parsedSlug = businessSlugSchema.safeParse(slugText);
  const normalizedSlug = parsedSlug.success ? parsedSlug.data : null;
  const localSlugMessage = parsedSlug.success ? null : getSlugValidationMessage(slugText);
  const availabilityQuery = useSlugAvailability(normalizedSlug ?? '', {
    enabled: createdBusiness === null && normalizedSlug !== null,
  });
  const isSlugTaken = availabilityQuery.data?.available === false;
  const parsedBaseHourlyRate = parseRublesToKopecks(baseHourlyRateRubles);

  const currentStepIndex = ONBOARDING_STEPS.findIndex((step) => step.id === stepId);
  const isScheduleValid = isTimeTextValid && hallScheduleSchema.safeParse(schedule).success;

  let slugAvailabilityContent: ReactNode = null;
  if (localSlugMessage !== null) {
    slugAvailabilityContent = <FieldError>{localSlugMessage}</FieldError>;
  } else if (availabilityQuery.isFetching) {
    slugAvailabilityContent = <FieldDescription>Проверяем доступность slug…</FieldDescription>;
  } else if (isSlugTaken) {
    slugAvailabilityContent = <FieldError>Этот slug уже занят — выберите другой.</FieldError>;
  } else if (availabilityQuery.data?.available === true) {
    slugAvailabilityContent = <FieldDescription>Slug свободен.</FieldDescription>;
  }

  function handleBusinessNameChange(nextName: string): void {
    setBusinessName(nextName);
    if (!hasEditedSlug) {
      setSlugText(generateBusinessSlugFromName(nextName));
    }
    if (businessFieldErrors.name !== undefined) {
      setBusinessFieldErrors({ ...businessFieldErrors, name: undefined });
    }
  }

  function handleSlugChange(nextSlug: string): void {
    setSlugText(nextSlug);
    setHasEditedSlug(true);
    if (businessFieldErrors.slug !== undefined) {
      setBusinessFieldErrors({ ...businessFieldErrors, slug: undefined });
    }
  }

  function goToStep(nextStepId: OnboardingStepId): void {
    setStepError(null);
    setStepId(nextStepId);
  }

  function handleBack(): void {
    switch (stepId) {
      case 'hall':
        goToStep('business');
        break;
      case 'schedule':
        goToStep('hall');
        break;
      case 'pricing':
        goToStep('schedule');
        break;
      default:
        break;
    }
  }

  async function handleBusinessSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (createdBusiness !== null) {
      goToStep('hall');
      return;
    }

    const nextFieldErrors: BusinessFieldErrors = {};
    const trimmedName = businessName.trim();
    if (trimmedName === '') {
      nextFieldErrors.name = 'Укажите название бизнеса.';
    } else if (trimmedName.length > 120) {
      nextFieldErrors.name = 'Название должно быть не длиннее 120 символов.';
    }
    if (normalizedSlug === null) {
      nextFieldErrors.slug = localSlugMessage ?? 'Проверьте slug.';
    } else if (isSlugTaken) {
      nextFieldErrors.slug = 'Этот slug уже занят — выберите другой.';
    }

    setBusinessFieldErrors(nextFieldErrors);
    setStepError(null);
    if (Object.keys(nextFieldErrors).length > 0 || normalizedSlug === null) {
      return;
    }

    try {
      const business = await createBusinessMutation.mutateAsync({
        name: trimmedName,
        slug: normalizedSlug,
        timezone: 'Europe/Moscow',
      });
      setCreatedBusiness(business);
      setStepId('hall');
    } catch (error) {
      if (error instanceof ApiRequestError && error.code === 'BUSINESS_SLUG_TAKEN') {
        setBusinessFieldErrors({ slug: getBusinessErrorMessage(error) });
      } else {
        setStepError(getBusinessErrorMessage(error));
      }
    }
  }

  function handleHallSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const nextFieldErrors: HallFieldErrors = {};
    const trimmedHallName = hallName.trim();
    if (trimmedHallName === '') {
      nextFieldErrors.name = 'Укажите название зала.';
    } else if (trimmedHallName.length > 80) {
      nextFieldErrors.name = 'Название зала должно быть не длиннее 80 символов.';
    }
    if (hallDescription.trim().length > 500) {
      nextFieldErrors.description = 'Описание должно быть не длиннее 500 символов.';
    }
    const parsedCapacity = parseCapacityInput(hallCapacity);
    if (parsedCapacity.error !== undefined) {
      nextFieldErrors.capacity = parsedCapacity.error;
    }

    setHallFieldErrors(nextFieldErrors);
    if (Object.keys(nextFieldErrors).length > 0) {
      return;
    }
    goToStep('schedule');
  }

  function handleScheduleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (!isScheduleValid) {
      setStepError('Исправьте ошибки в расписании, прежде чем продолжить.');
      return;
    }
    goToStep('pricing');
  }

  async function handlePricingSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setStepError(null);
    if (parsedBaseHourlyRate === null) {
      setRateError('Укажите положительную ставку в рублях, например 1500.');
      return;
    }
    setRateError(null);
    if (createdBusiness === null) {
      goToStep('business');
      return;
    }

    setIsSubmitting(true);
    try {
      let hallId = createdHallId;
      if (hallId === null) {
        const createdHall = await createHallMutation.mutateAsync({
          name: hallName.trim(),
          description: hallDescription.trim() === '' ? null : hallDescription.trim(),
          capacity: parseCapacityInput(hallCapacity).capacity,
          baseHourlyRate: parsedBaseHourlyRate,
        });
        hallId = createdHall.id;
        setCreatedHallId(hallId);
      }
      await saveScheduleMutation.mutateAsync({ hallId, schedule });
      setStepId('done');
    } catch (error) {
      setStepError(getHallErrorMessage(error));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-lg">
      <header className="flex flex-wrap items-center justify-between gap-md rounded-card border border-border bg-card p-lg shadow-sm">
        <div>
          <p className="text-xs font-semibold tracking-wide text-primary uppercase">Онбординг</p>
          <h1 className="mt-xs text-2xl font-bold text-foreground">Создание бизнеса</h1>
          <p className="mt-sm text-sm text-muted-foreground">
            Четыре коротких шага: бизнес и публичная ссылка, первый зал, расписание и базовый тариф.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-sm">
          {authSession.memberships.length > 0 ? (
            <Link to="/admin" className={buttonClassName({ variant: 'secondary', size: 'sm' })}>
              В админку
            </Link>
          ) : null}
          <UserMenu phone={authSession.user.phone} />
        </div>
      </header>

      <ol aria-label="Шаги онбординга" className="grid gap-sm sm:grid-cols-5">
        {ONBOARDING_STEPS.map((step, stepIndex) => {
          const isCurrent = step.id === stepId;
          const isCompleted = stepIndex < currentStepIndex;
          return (
            <li
              key={step.id}
              aria-current={isCurrent ? 'step' : undefined}
              className={
                isCurrent
                  ? 'flex items-center gap-sm rounded-control border border-primary bg-card px-md py-2 shadow-sm'
                  : 'flex items-center gap-sm rounded-control border border-border bg-card px-md py-2'
              }
            >
              <span
                className={
                  isCurrent || isCompleted
                    ? 'flex size-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-on-primary'
                    : 'flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold text-muted-foreground'
                }
              >
                {isCompleted ? <Check aria-hidden="true" className="size-3.5" /> : stepIndex + 1}
              </span>
              <span className="min-w-0">
                <span
                  className={
                    isCurrent
                      ? 'block text-sm font-semibold text-foreground'
                      : 'block text-sm font-medium text-muted-foreground'
                  }
                >
                  {step.title}
                </span>
                <span className="block text-xs text-muted-foreground">{step.description}</span>
              </span>
            </li>
          );
        })}
      </ol>

      {stepError === null ? null : (
        <p
          role="alert"
          className="rounded-control bg-destructive/10 px-md py-sm text-sm text-destructive"
        >
          {stepError}
        </p>
      )}

      {stepId === 'business' && createdBusiness === null ? (
        <form
          className="flex flex-col gap-md rounded-card border border-border bg-card p-lg shadow-sm"
          noValidate
          onSubmit={handleBusinessSubmit}
        >
          <div>
            <h2 className="text-lg font-semibold text-foreground">Название и публичная ссылка</h2>
            <p className="mt-xs text-sm text-muted-foreground">
              После этого шага бизнес уже будет создан — его название, slug и таймзону можно
              изменить в настройках.
            </p>
          </div>

          <Field name="businessName">
            <FieldLabel>Название бизнеса</FieldLabel>
            <Input
              name="businessName"
              value={businessName}
              placeholder="Например, студия «Лофт»"
              disabled={createBusinessMutation.isPending}
              aria-invalid={businessFieldErrors.name !== undefined}
              onChange={(event) => handleBusinessNameChange(event.target.value)}
            />
            <FieldDescription>Так бизнес увидят клиенты на странице бронирования.</FieldDescription>
            {businessFieldErrors.name === undefined ? null : (
              <FieldError>{businessFieldErrors.name}</FieldError>
            )}
          </Field>

          <Field name="businessSlug">
            <FieldLabel>Slug публичной ссылки</FieldLabel>
            <Input
              name="businessSlug"
              value={slugText}
              placeholder="demo-studio"
              disabled={createBusinessMutation.isPending}
              aria-invalid={
                localSlugMessage !== null || isSlugTaken || businessFieldErrors.slug !== undefined
              }
              onChange={(event) => handleSlugChange(event.target.value)}
            />
            <FieldDescription>
              Строчные латинские буквы, цифры и дефис, 3–40 символов. Ссылка:{' '}
              {normalizedSlug === null ? '—' : buildPublicBookingUrl(normalizedSlug)}
            </FieldDescription>
            {slugAvailabilityContent}
            {businessFieldErrors.slug === undefined ? null : (
              <FieldError>{businessFieldErrors.slug}</FieldError>
            )}
          </Field>

          <p className="text-sm text-muted-foreground">
            Таймзона по умолчанию — Europe/Moscow; её можно сменить в настройках бизнеса.
          </p>

          <div className="flex justify-end">
            <Button type="submit" disabled={createBusinessMutation.isPending || isSlugTaken}>
              {createBusinessMutation.isPending ? 'Создаём бизнес…' : 'Создать бизнес и продолжить'}
            </Button>
          </div>
        </form>
      ) : null}

      {stepId === 'business' && createdBusiness !== null ? (
        <section className="flex flex-col gap-md rounded-card border border-border bg-card p-lg shadow-sm">
          <h2 className="text-lg font-semibold text-foreground">Бизнес создан</h2>
          <p className="text-sm text-foreground">
            «{createdBusiness.name}» — slug{' '}
            <code className="text-primary">{createdBusiness.slug}</code>, таймзона{' '}
            {createdBusiness.timezone}.
          </p>
          <p className="text-sm text-muted-foreground">
            Название, slug и таймзону можно изменить позже в настройках бизнеса.
          </p>
          <div className="flex flex-wrap justify-end gap-sm">
            <Link to="/admin" className={buttonClassName({ variant: 'ghost' })}>
              В админку
            </Link>
            <Button
              type="button"
              onClick={() => {
                goToStep('hall');
              }}
            >
              Далее
            </Button>
          </div>
        </section>
      ) : null}

      {stepId === 'hall' ? (
        <form
          className="flex flex-col gap-md rounded-card border border-border bg-card p-lg shadow-sm"
          noValidate
          onSubmit={handleHallSubmit}
        >
          <div>
            <h2 className="text-lg font-semibold text-foreground">Первый зал</h2>
            <p className="mt-xs text-sm text-muted-foreground">
              Зал можно добавить и позже, но для бронирований нужен хотя бы один. Новый зал получит
              расписание 10:00–22:00 на все дни.
            </p>
          </div>

          <Field name="hallName">
            <FieldLabel>Название зала</FieldLabel>
            <Input
              name="hallName"
              value={hallName}
              placeholder="Например, Большой зал"
              aria-invalid={hallFieldErrors.name !== undefined}
              onChange={(event) => {
                setHallName(event.target.value);
                if (hallFieldErrors.name !== undefined) {
                  setHallFieldErrors({ ...hallFieldErrors, name: undefined });
                }
              }}
            />
            {hallFieldErrors.name === undefined ? null : (
              <FieldError>{hallFieldErrors.name}</FieldError>
            )}
          </Field>

          <Field name="hallDescription">
            <FieldLabel>Описание</FieldLabel>
            <textarea
              name="hallDescription"
              rows={3}
              value={hallDescription}
              placeholder="Что есть в зале: сцена, проектор, звук…"
              aria-invalid={hallFieldErrors.description !== undefined}
              className="w-full rounded-control border border-border bg-card px-md py-2.5 text-base text-foreground transition-colors duration-200 placeholder:text-muted-foreground focus-visible:border-primary"
              onChange={(event) => setHallDescription(event.target.value)}
            />
            <FieldDescription>Необязательно, до 500 символов.</FieldDescription>
            {hallFieldErrors.description === undefined ? null : (
              <FieldError>{hallFieldErrors.description}</FieldError>
            )}
          </Field>

          <Field name="hallCapacity">
            <FieldLabel>Вместимость, чел.</FieldLabel>
            <Input
              name="hallCapacity"
              type="number"
              min={1}
              max={10_000}
              inputMode="numeric"
              value={hallCapacity}
              placeholder="Например, 40"
              aria-invalid={hallFieldErrors.capacity !== undefined}
              onChange={(event) => {
                setHallCapacity(event.target.value);
                if (hallFieldErrors.capacity !== undefined) {
                  setHallFieldErrors({ ...hallFieldErrors, capacity: undefined });
                }
              }}
            />
            {hallFieldErrors.capacity === undefined ? null : (
              <FieldError>{hallFieldErrors.capacity}</FieldError>
            )}
          </Field>

          <div className="flex flex-wrap justify-between gap-sm">
            <Button type="button" variant="ghost" onClick={handleBack}>
              Назад
            </Button>
            <Button type="submit">Далее</Button>
          </div>
        </form>
      ) : null}

      {stepId === 'schedule' ? (
        <form
          className="flex flex-col gap-md rounded-card border border-border bg-card p-lg shadow-sm"
          noValidate
          onSubmit={handleScheduleSubmit}
        >
          <div>
            <h2 className="text-lg font-semibold text-foreground">Рабочие дни и часы</h2>
            <p className="mt-xs text-sm text-muted-foreground">
              По умолчанию зал работает ежедневно с 10:00 до 22:00 в таймзоне Europe/Moscow. Один
              интервал на день; время нерабочих дней не учитывается.
            </p>
          </div>

          <ScheduleEditor
            schedule={schedule}
            onChange={(nextSchedule) => {
              setSchedule(nextSchedule);
              if (stepError !== null) {
                setStepError(null);
              }
            }}
            onDraftValidityChange={setIsTimeTextValid}
            idPrefix="onboarding-schedule"
          />

          {isScheduleValid ? null : (
            <p role="alert" className="text-sm text-destructive">
              Исправьте ошибки в расписании: время закрытия должно быть позже открытия, а время — в
              формате ЧЧ:ММ.
            </p>
          )}

          <div className="flex flex-wrap justify-between gap-sm">
            <Button type="button" variant="ghost" onClick={handleBack}>
              Назад
            </Button>
            <Button type="submit" disabled={!isScheduleValid}>
              Далее
            </Button>
          </div>
        </form>
      ) : null}

      {stepId === 'pricing' ? (
        <form
          className="flex flex-col gap-md rounded-card border border-border bg-card p-lg shadow-sm"
          noValidate
          onSubmit={handlePricingSubmit}
        >
          <div>
            <h2 className="text-lg font-semibold text-foreground">Базовый тариф</h2>
            <p className="mt-xs text-sm text-muted-foreground">
              Ставка за час для всех дней и часов. Особые правила по дням, времени и длительности
              можно добавить позже в разделе «Тарифы» зала.
            </p>
          </div>

          <div className="rounded-control border border-border bg-background px-md py-3 text-sm text-foreground">
            <p>
              <span className="font-medium">Бизнес:</span>{' '}
              {createdBusiness === null ? '—' : createdBusiness.name}
            </p>
            <p className="mt-xs">
              <span className="font-medium">Зал:</span>{' '}
              {hallName.trim() === '' ? '—' : hallName.trim()}
            </p>
            <p className="mt-xs">
              <span className="font-medium">Расписание:</span> {describeScheduleSummary(schedule)}
            </p>
          </div>

          <Field name="baseHourlyRate">
            <FieldLabel>Стоимость аренды, ₽/час</FieldLabel>
            <Input
              name="baseHourlyRate"
              inputMode="decimal"
              value={baseHourlyRateRubles}
              disabled={isSubmitting}
              aria-invalid={rateError !== null}
              onChange={(event) => {
                setBaseHourlyRateRubles(event.target.value);
                if (rateError !== null) {
                  setRateError(null);
                }
              }}
            />
            <FieldDescription>
              {parsedBaseHourlyRate === null
                ? 'Например, 1500. Ставка должна быть больше нуля.'
                : `Будет сохранено: ${formatKopecksAsRubles(parsedBaseHourlyRate)} в час.`}
            </FieldDescription>
            {rateError === null ? null : <FieldError>{rateError}</FieldError>}
          </Field>

          <div className="flex flex-wrap justify-between gap-sm">
            <Button type="button" variant="ghost" disabled={isSubmitting} onClick={handleBack}>
              Назад
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Создаём зал…' : 'Создать зал и завершить'}
            </Button>
          </div>
        </form>
      ) : null}

      {stepId === 'done' && createdBusiness !== null ? (
        <section className="flex flex-col items-start gap-md rounded-card border border-border bg-card p-lg shadow-sm">
          <span className="flex size-10 items-center justify-center rounded-full bg-primary/10 text-primary">
            <CheckCircle2 aria-hidden="true" className="size-6" />
          </span>
          <div>
            <h2 className="text-lg font-semibold text-foreground">Бизнес готов к работе!</h2>
            <p className="mt-xs text-sm text-muted-foreground">
              «{createdBusiness.name}» и зал «{hallName.trim()}» настроены: расписание{' '}
              {describeScheduleSummary(schedule)}, базовый тариф{' '}
              {parsedBaseHourlyRate === null ? '—' : formatKopecksAsRubles(parsedBaseHourlyRate)} в
              час.
            </p>
          </div>

          <div className="flex w-full flex-wrap items-center justify-between gap-sm rounded-control border border-border bg-background px-md py-3">
            <div className="min-w-0">
              <p className="text-sm font-medium text-foreground">Публичная ссылка для клиентов</p>
              <a
                href={buildPublicBookingUrl(createdBusiness.slug)}
                target="_blank"
                rel="noreferrer"
                className="mt-xs block max-w-full truncate text-sm font-medium text-primary hover:underline"
              >
                {buildPublicBookingUrl(createdBusiness.slug)}
              </a>
            </div>
            <CopyButton value={buildPublicBookingUrl(createdBusiness.slug)} />
          </div>

          <p className="text-sm text-muted-foreground">
            Календарь бронирований уже доступен: создавайте брони кликом по свободному слоту,
            переносите и отменяйте их, а также добавляйте новые залы и правила тарифов.
          </p>

          <div className="flex flex-wrap items-center gap-sm">
            <Link
              to="/admin/$businessId/calendar"
              params={{ businessId: createdBusiness.id }}
              className={buttonClassName()}
            >
              Перейти в календарь
            </Link>
            <Link
              to="/admin/$businessId/halls"
              params={{ businessId: createdBusiness.id }}
              className={buttonClassName({ variant: 'secondary' })}
            >
              Залы и расписание
            </Link>
            <Link
              to="/admin/$businessId/settings"
              params={{ businessId: createdBusiness.id }}
              className={buttonClassName({ variant: 'ghost' })}
            >
              Настройки бизнеса
            </Link>
          </div>
        </section>
      ) : null}
    </div>
  );
}

/**
 * `/onboarding` route: requires a session and runs the business creation wizard
 * («Бизнес и slug → первый зал → расписание → базовый тариф → готово»).
 *
 * @remarks The business is created on the first step; hall, base rate and schedule are saved on the final step. The wizard is always available, so a user can create several businesses. See {@link http://localhost:3002/docs/features/onboarding | Onboarding}.
 */
export const Route = createFileRoute('/onboarding')({
  beforeLoad: async ({ context, location }) => {
    const authSession = await context.queryClient.ensureQueryData(sessionQueryOptions());
    if (authSession === null) {
      throw redirect({ to: '/login', search: { redirect: location.href } });
    }
    return { authSession };
  },
  component: OnboardingPage,
});
