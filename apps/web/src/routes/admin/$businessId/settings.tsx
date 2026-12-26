import { businessSlugSchema, type UpdateBusinessInput } from '@booking/contracts';
import { createFileRoute } from '@tanstack/react-router';
import { type FormEvent, type ReactNode, useEffect, useState } from 'react';
import { FormLoadingSkeleton } from '../../../components/layouts/loading-skeletons';
import {
  Button,
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  toast,
} from '../../../components/ui';
import {
  useBusiness,
  useSlugAvailability,
  useUpdateBusiness,
} from '../../../features/businesses/api';
import { getBusinessErrorMessage } from '../../../features/businesses/business-error-messages';
import { CopyButton } from '../../../features/businesses/copy-button';
import { buildPublicBookingUrl } from '../../../features/businesses/public-url';
import { getSlugValidationMessage } from '../../../features/businesses/slug-validation-messages';
import { getTimezoneOptions } from '../../../features/businesses/timezones';

interface SettingsFieldErrors {
  name?: string;
  slug?: string;
  timezone?: string;
}

function BusinessSettingsPage() {
  const { businessId } = Route.useParams();
  const { authSession } = Route.useRouteContext();
  const businessQuery = useBusiness(businessId);
  const updateBusinessMutation = useUpdateBusiness(businessId);

  const membership = authSession.memberships.find(
    (candidateMembership) => candidateMembership.businessId === businessId,
  );
  const isOwner = membership?.role === 'owner';
  const business = businessQuery.data;

  const [name, setName] = useState('');
  const [slugText, setSlugText] = useState('');
  const [timezone, setTimezone] = useState('Europe/Moscow');
  const [fieldErrors, setFieldErrors] = useState<SettingsFieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (business !== undefined) {
      setName(business.name);
      setSlugText(business.slug);
      setTimezone(business.timezone);
    }
  }, [business]);

  const parsedSlug = businessSlugSchema.safeParse(slugText);
  const normalizedSlug = parsedSlug.success ? parsedSlug.data : null;
  const localSlugMessage = parsedSlug.success ? null : getSlugValidationMessage(slugText);
  const isSlugChanged = business !== undefined && normalizedSlug !== business.slug;
  const availabilityQuery = useSlugAvailability(normalizedSlug ?? '', {
    enabled: isOwner && normalizedSlug !== null && isSlugChanged,
    excludeBusinessId: businessId,
  });
  const isSlugTaken = isSlugChanged && availabilityQuery.data?.available === false;
  const timezoneOptions = getTimezoneOptions(business?.timezone ?? timezone);
  const savedPublicBookingUrl = business === undefined ? '' : buildPublicBookingUrl(business.slug);

  let slugStatusContent: ReactNode = null;
  if (localSlugMessage !== null) {
    slugStatusContent = <FieldError>{localSlugMessage}</FieldError>;
  } else if (isSlugChanged && availabilityQuery.isFetching) {
    slugStatusContent = <FieldDescription>Проверяем доступность адреса…</FieldDescription>;
  } else if (isSlugTaken) {
    slugStatusContent = <FieldError>Этот адрес уже занят — выберите другой.</FieldError>;
  } else if (isSlugChanged && availabilityQuery.data?.available === true) {
    slugStatusContent = <FieldDescription>Адрес свободен.</FieldDescription>;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!isOwner || business === undefined) {
      return;
    }

    const nextFieldErrors: SettingsFieldErrors = {};
    const trimmedName = name.trim();
    if (trimmedName === '') {
      nextFieldErrors.name = 'Укажите название бизнеса.';
    } else if (trimmedName.length > 120) {
      nextFieldErrors.name = 'Название должно быть не длиннее 120 символов.';
    }

    if (normalizedSlug === null) {
      nextFieldErrors.slug = localSlugMessage ?? 'Проверьте адрес публичной ссылки.';
    } else if (isSlugTaken) {
      nextFieldErrors.slug = 'Этот адрес уже занят — выберите другой.';
    }

    setFieldErrors(nextFieldErrors);
    setFormError(null);
    if (Object.keys(nextFieldErrors).length > 0) {
      return;
    }

    const businessPatch: UpdateBusinessInput = {};
    if (trimmedName !== business.name) {
      businessPatch.name = trimmedName;
    }
    if (normalizedSlug !== null && normalizedSlug !== business.slug) {
      businessPatch.slug = normalizedSlug;
    }
    if (timezone !== business.timezone) {
      businessPatch.timezone = timezone;
    }
    if (
      businessPatch.name === undefined &&
      businessPatch.slug === undefined &&
      businessPatch.timezone === undefined
    ) {
      toast('Изменений нет', { description: 'Вы не изменили ни одно поле.' });
      return;
    }

    try {
      await updateBusinessMutation.mutateAsync(businessPatch);
      toast('Настройки сохранены', {
        description:
          businessPatch.slug === undefined
            ? undefined
            : 'Не забудьте отправить клиентам новую публичную ссылку.',
      });
    } catch (error) {
      setFormError(getBusinessErrorMessage(error));
    }
  }

  return (
    <section className="flex flex-col gap-md rounded-card border border-border bg-card p-lg shadow-sm">
      <div>
        <h2 className="text-lg font-semibold text-foreground">Настройки бизнеса</h2>
        <p className="mt-xs text-sm text-muted-foreground">
          Название, таймзона и публичная ссылка. Таймзона определяет, как время расписания
          переводится в UTC.
        </p>
      </div>

      {businessQuery.isPending ? <FormLoadingSkeleton label="Загружаем настройки…" /> : null}

      {businessQuery.isError ? (
        <p role="alert" className="text-sm text-destructive">
          {getBusinessErrorMessage(businessQuery.error)}
        </p>
      ) : null}

      {business !== undefined ? (
        <>
          {isOwner ? null : (
            <p
              role="status"
              className="rounded-control bg-muted px-md py-sm text-sm text-muted-foreground"
            >
              Изменять название, таймзону и адрес публичной ссылки может только владелец бизнеса. Вы
              вошли как администратор — настройки доступны для просмотра.
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-sm rounded-control border border-border bg-background px-md py-3">
            <div className="min-w-0">
              <p className="text-sm font-medium text-foreground">Публичная ссылка</p>
              <a
                href={savedPublicBookingUrl}
                target="_blank"
                rel="noreferrer"
                className="mt-xs block max-w-full truncate text-sm font-medium text-primary hover:underline"
              >
                {savedPublicBookingUrl}
              </a>
            </div>
            <CopyButton value={savedPublicBookingUrl} />
          </div>

          <form className="flex flex-col gap-md" noValidate onSubmit={handleSubmit}>
            <Field name="businessName">
              <FieldLabel>Название бизнеса</FieldLabel>
              <Input
                name="businessName"
                value={name}
                disabled={!isOwner || updateBusinessMutation.isPending}
                aria-invalid={fieldErrors.name !== undefined}
                onChange={(event) => setName(event.target.value)}
              />
              {fieldErrors.name === undefined ? null : <FieldError>{fieldErrors.name}</FieldError>}
            </Field>

            <Field name="businessSlug">
              <FieldLabel>Адрес публичной ссылки</FieldLabel>
              <Input
                name="businessSlug"
                value={slugText}
                disabled={!isOwner || updateBusinessMutation.isPending}
                aria-invalid={
                  localSlugMessage !== null || isSlugTaken || fieldErrors.slug !== undefined
                }
                onChange={(event) => {
                  setSlugText(event.target.value);
                  if (fieldErrors.slug !== undefined) {
                    setFieldErrors({ ...fieldErrors, slug: undefined });
                  }
                }}
              />
              <FieldDescription>
                Строчные латинские буквы, цифры и дефис, 3–40 символов. Ссылка:{' '}
                {buildPublicBookingUrl(normalizedSlug ?? business.slug)}
              </FieldDescription>

              {slugStatusContent}

              {fieldErrors.slug === undefined ? null : <FieldError>{fieldErrors.slug}</FieldError>}

              {isSlugChanged && normalizedSlug !== null && !isSlugTaken ? (
                <p
                  role="alert"
                  className="rounded-control border border-accent/40 bg-accent/10 px-md py-sm text-sm text-foreground"
                >
                  После смены адреса старая публичная ссылка ({buildPublicBookingUrl(business.slug)}
                  ) перестанет работать. Отправьте клиентам новую ссылку.
                </p>
              ) : null}
            </Field>

            <Field name="businessTimezone">
              <FieldLabel>Таймзона бизнеса</FieldLabel>
              <Select
                items={timezoneOptions}
                value={timezone}
                disabled={!isOwner || updateBusinessMutation.isPending}
                onValueChange={(nextTimezone) => {
                  if (typeof nextTimezone === 'string') {
                    setTimezone(nextTimezone);
                  }
                }}
              >
                <SelectTrigger aria-label="Таймзона бизнеса">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {timezoneOptions.map((timezoneOption) => (
                    <SelectItem key={timezoneOption.value} value={timezoneOption.value}>
                      {timezoneOption.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FieldDescription>
                Время в расписании задаётся в этой таймзоне; при смене таймзоны минуты расписания не
                пересчитываются.
              </FieldDescription>
              {fieldErrors.timezone === undefined ? null : (
                <FieldError>{fieldErrors.timezone}</FieldError>
              )}
            </Field>

            {formError === null ? null : (
              <p
                role="alert"
                className="rounded-control border border-destructive/30 bg-card px-md py-sm text-sm text-destructive"
              >
                {formError}
              </p>
            )}

            <div className="flex justify-end">
              <Button
                type="submit"
                disabled={!isOwner || updateBusinessMutation.isPending || isSlugTaken}
              >
                {updateBusinessMutation.isPending ? 'Сохраняем…' : 'Сохранить настройки'}
              </Button>
            </div>
          </form>
        </>
      ) : null}
    </section>
  );
}

/**
 * `/admin/$businessId/settings` route: business name, timezone and public slug (editable by the owner only).
 *
 * @remarks See {@link http://localhost:3002/docs/features/businesses-and-halls#settings | Business settings}.
 */
export const Route = createFileRoute('/admin/$businessId/settings')({
  component: BusinessSettingsPage,
});
