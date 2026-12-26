import { DEFAULT_BASE_HOURLY_RATE, type Hall } from '@booking/contracts';
import { type FormEvent, useEffect, useState } from 'react';
import {
  Button,
  Dialog,
  DialogBackdrop,
  DialogContent,
  DialogDescription,
  DialogTitle,
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
  Input,
} from '../../components/ui';
import { formatKopecksAsRublesInput, parseRublesToKopecks } from '../../lib/money';
import { getHallErrorMessage } from './hall-error-messages';

/**
 * Values submitted by {@link HallFormDialog}.
 *
 * @remarks `baseHourlyRate` is present only when creating a hall; it seeds the fallback pricing rule. See {@link http://localhost:3002/docs/features/businesses-and-halls#halls | Halls}.
 */
export interface HallFormSubmission {
  readonly name: string;
  readonly description: string | null;
  readonly capacity: number | null;
  readonly baseHourlyRate?: number;
}

/**
 * Props of {@link HallFormDialog}.
 *
 * @remarks See {@link http://localhost:3002/docs/features/businesses-and-halls#frontend | Businesses and halls frontend}.
 */
export interface HallFormDialogProps {
  readonly open: boolean;
  readonly mode: 'create' | 'edit';
  readonly hall?: Hall;
  readonly onOpenChange: (open: boolean) => void;
  readonly onSubmit: (submission: HallFormSubmission) => Promise<void>;
}

interface HallFieldErrors {
  name?: string;
  description?: string;
  capacity?: string;
  baseHourlyRate?: string;
}

/**
 * Controlled dialog with the create/edit form of a hall.
 *
 * @param props - Open state, mode, edited hall, close callback and async submit callback.
 * @returns Dialog with name, description, capacity and (on create) base hourly rate fields.
 * @remarks Validates fields locally, shows API errors (for example `HALL_NAME_TAKEN`) through `getHallErrorMessage`. See {@link http://localhost:3002/docs/features/businesses-and-halls#frontend | Businesses and halls frontend}.
 */
export function HallFormDialog({ open, mode, hall, onOpenChange, onSubmit }: HallFormDialogProps) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [capacity, setCapacity] = useState('');
  const [baseHourlyRateRubles, setBaseHourlyRateRubles] = useState(
    formatKopecksAsRublesInput(DEFAULT_BASE_HOURLY_RATE),
  );
  const [fieldErrors, setFieldErrors] = useState<HallFieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!open) {
      return;
    }
    setName(hall?.name ?? '');
    setDescription(hall?.description ?? '');
    setCapacity(
      hall?.capacity === null || hall?.capacity === undefined ? '' : String(hall.capacity),
    );
    setBaseHourlyRateRubles(formatKopecksAsRublesInput(DEFAULT_BASE_HOURLY_RATE));
    setFieldErrors({});
    setFormError(null);
  }, [open, hall]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const nextFieldErrors: HallFieldErrors = {};
    const trimmedName = name.trim();
    if (trimmedName === '') {
      nextFieldErrors.name = 'Укажите название зала.';
    } else if (trimmedName.length > 80) {
      nextFieldErrors.name = 'Название зала должно быть не длиннее 80 символов.';
    }

    const trimmedDescription = description.trim();
    if (trimmedDescription.length > 500) {
      nextFieldErrors.description = 'Описание должно быть не длиннее 500 символов.';
    }

    let parsedCapacity: number | null = null;
    if (capacity.trim() !== '') {
      const capacityNumber = Number(capacity.trim());
      if (!Number.isInteger(capacityNumber) || capacityNumber < 1 || capacityNumber > 10_000) {
        nextFieldErrors.capacity = 'Вместимость — целое число от 1 до 10 000.';
      } else {
        parsedCapacity = capacityNumber;
      }
    }

    let parsedBaseHourlyRate: number | undefined;
    if (mode === 'create') {
      const baseHourlyRate = parseRublesToKopecks(baseHourlyRateRubles);
      if (baseHourlyRate === null) {
        nextFieldErrors.baseHourlyRate = 'Укажите положительную ставку в рублях, например 1500.';
      } else {
        parsedBaseHourlyRate = baseHourlyRate;
      }
    }

    setFieldErrors(nextFieldErrors);
    if (Object.keys(nextFieldErrors).length > 0) {
      return;
    }

    setFormError(null);
    setIsSubmitting(true);
    try {
      await onSubmit({
        name: trimmedName,
        description: trimmedDescription === '' ? null : trimmedDescription,
        capacity: parsedCapacity,
        baseHourlyRate: parsedBaseHourlyRate,
      });
    } catch (error) {
      setFormError(getHallErrorMessage(error));
    } finally {
      setIsSubmitting(false);
    }
  }

  const isCreateMode = mode === 'create';
  let submitButtonLabel = 'Сохранить';
  if (isSubmitting) {
    submitButtonLabel = 'Сохранение…';
  } else if (isCreateMode) {
    submitButtonLabel = 'Создать зал';
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!isSubmitting) {
          onOpenChange(nextOpen);
        }
      }}
    >
      <DialogBackdrop />
      <DialogContent>
        <DialogTitle>{isCreateMode ? 'Новый зал' : 'Редактировать зал'}</DialogTitle>
        <DialogDescription>
          Название уникально внутри бизнеса и не зависит от регистра. Новый зал получает расписание
          10:00–22:00 на все дни и базовый тариф.
        </DialogDescription>

        <form className="mt-lg flex flex-col gap-md" noValidate onSubmit={handleSubmit}>
          <Field name="hallName">
            <FieldLabel>Название зала</FieldLabel>
            <Input
              name="hallName"
              value={name}
              placeholder="Например, Большой зал"
              aria-invalid={fieldErrors.name !== undefined}
              onChange={(event) => setName(event.target.value)}
            />
            {fieldErrors.name === undefined ? null : <FieldError>{fieldErrors.name}</FieldError>}
          </Field>

          <Field name="hallDescription">
            <FieldLabel>Описание</FieldLabel>
            <textarea
              name="hallDescription"
              rows={3}
              value={description}
              placeholder="Что есть в зале: сцена, проектор, звук…"
              aria-invalid={fieldErrors.description !== undefined}
              className="w-full rounded-control border border-border bg-card px-md py-2.5 text-base text-foreground transition-colors duration-200 placeholder:text-muted-foreground focus-visible:border-primary"
              onChange={(event) => setDescription(event.target.value)}
            />
            <FieldDescription>Необязательно, до 500 символов.</FieldDescription>
            {fieldErrors.description === undefined ? null : (
              <FieldError>{fieldErrors.description}</FieldError>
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
              value={capacity}
              placeholder="Например, 40"
              aria-invalid={fieldErrors.capacity !== undefined}
              onChange={(event) => setCapacity(event.target.value)}
            />
            {fieldErrors.capacity === undefined ? null : (
              <FieldError>{fieldErrors.capacity}</FieldError>
            )}
          </Field>

          {isCreateMode ? (
            <Field name="hallBaseRate">
              <FieldLabel>Базовый тариф, ₽/час</FieldLabel>
              <Input
                name="hallBaseRate"
                inputMode="decimal"
                value={baseHourlyRateRubles}
                aria-invalid={fieldErrors.baseHourlyRate !== undefined}
                onChange={(event) => setBaseHourlyRateRubles(event.target.value)}
              />
              <FieldDescription>
                Действует для всех дней и часов, пока вы не добавите особые правила в тарифах. По
                умолчанию — 1500 ₽/час.
              </FieldDescription>
              {fieldErrors.baseHourlyRate === undefined ? null : (
                <FieldError>{fieldErrors.baseHourlyRate}</FieldError>
              )}
            </Field>
          ) : null}

          {formError === null ? null : (
            <p
              role="alert"
              className="rounded-control bg-destructive/10 px-md py-sm text-sm text-destructive"
            >
              {formError}
            </p>
          )}

          <div className="flex flex-wrap justify-end gap-sm">
            <Button
              type="button"
              variant="ghost"
              disabled={isSubmitting}
              onClick={() => onOpenChange(false)}
            >
              Отмена
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {submitButtonLabel}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
