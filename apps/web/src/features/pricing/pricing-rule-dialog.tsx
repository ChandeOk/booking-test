import type { PricingRule } from '@booking/contracts';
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../../components/ui';
import {
  formatKopecksAsRubles,
  formatKopecksAsRublesInput,
  parseRublesToKopecks,
} from '../../lib/money';
import { formatMinuteOfDay, parseTimeOfDay, WEEKDAY_NAMES } from '../halls/schedule-time';
import { getPricingErrorMessage } from './pricing-error-messages';

/**
 * Values submitted by {@link PricingRuleDialog}.
 *
 * @remarks See {@link http://localhost:3002/docs/features/pricing#model | Pricing model}.
 */
export interface PricingRuleSubmission {
  readonly dayOfWeek: number | null;
  readonly startsAtMinute: number;
  readonly endsAtMinute: number;
  readonly durationFromMinutes: number;
  readonly pricePerHour: number;
}

/**
 * Props of {@link PricingRuleDialog}.
 *
 * @remarks See {@link http://localhost:3002/docs/features/pricing#frontend | Pricing frontend}.
 */
export interface PricingRuleDialogProps {
  readonly open: boolean;
  readonly mode: 'create' | 'edit';
  readonly rule?: PricingRule;
  readonly onOpenChange: (open: boolean) => void;
  readonly onSubmit: (submission: PricingRuleSubmission) => Promise<void>;
}

interface PricingRuleFieldErrors {
  startsAt?: string;
  endsAt?: string;
  durationFromMinutes?: string;
  pricePerHour?: string;
}

const DAY_OF_WEEK_OPTIONS = [
  { value: 'any', label: 'Любой день' },
  ...[1, 2, 3, 4, 5, 6, 7].map((dayOfWeek) => ({
    value: String(dayOfWeek),
    label: WEEKDAY_NAMES[dayOfWeek] ?? `День ${dayOfWeek}`,
  })),
];

const DEFAULT_RULE_STARTS_AT_MINUTE = 600;
const DEFAULT_RULE_ENDS_AT_MINUTE = 720;
const MAX_MINUTE_OF_DAY = 1440;

/**
 * Controlled dialog with the create/edit form of a pricing rule.
 *
 * @param props - Open state, mode, edited rule, close callback and async submit callback.
 * @returns Dialog with weekday, time window, duration threshold and hourly rate fields.
 * @remarks Validates fields locally; API errors (`PRICING_RULE_CONFLICT`, `PRICING_RULE_INVALID`, …) are shown via `getPricingErrorMessage`. The fallback rule can be edited like any other rule. See {@link http://localhost:3002/docs/features/pricing#frontend | Pricing frontend}.
 */
export function PricingRuleDialog({
  open,
  mode,
  rule,
  onOpenChange,
  onSubmit,
}: PricingRuleDialogProps) {
  const [dayOfWeekValue, setDayOfWeekValue] = useState('any');
  const [startsAtText, setStartsAtText] = useState(
    formatMinuteOfDay(DEFAULT_RULE_STARTS_AT_MINUTE),
  );
  const [endsAtText, setEndsAtText] = useState(formatMinuteOfDay(DEFAULT_RULE_ENDS_AT_MINUTE));
  const [durationFromText, setDurationFromText] = useState('0');
  const [pricePerHourText, setPricePerHourText] = useState('');
  const [fieldErrors, setFieldErrors] = useState<PricingRuleFieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!open) {
      return;
    }
    setDayOfWeekValue(
      rule?.dayOfWeek === null || rule?.dayOfWeek === undefined ? 'any' : String(rule.dayOfWeek),
    );
    setStartsAtText(formatMinuteOfDay(rule?.startsAtMinute ?? DEFAULT_RULE_STARTS_AT_MINUTE));
    setEndsAtText(formatMinuteOfDay(rule?.endsAtMinute ?? DEFAULT_RULE_ENDS_AT_MINUTE));
    setDurationFromText(String(rule?.durationFromMinutes ?? 0));
    setPricePerHourText(rule === undefined ? '' : formatKopecksAsRublesInput(rule.pricePerHour));
    setFieldErrors({});
    setFormError(null);
  }, [open, rule]);

  const parsedPricePerHour = parseRublesToKopecks(pricePerHourText, { allowZero: true });

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const nextFieldErrors: PricingRuleFieldErrors = {};
    const parsedStartsAt = parseTimeOfDay(startsAtText);
    const parsedEndsAt = parseTimeOfDay(endsAtText);
    if (parsedStartsAt === null) {
      nextFieldErrors.startsAt = 'Укажите время в формате ЧЧ:ММ (допустимо 24:00).';
    }
    if (parsedEndsAt === null) {
      nextFieldErrors.endsAt = 'Укажите время в формате ЧЧ:ММ (допустимо 24:00).';
    }
    if (parsedStartsAt !== null && parsedEndsAt !== null && parsedStartsAt >= parsedEndsAt) {
      nextFieldErrors.endsAt = 'Время окончания должно быть позже времени начала.';
    }

    const durationFromMinutes = Number(durationFromText.trim());
    if (
      durationFromText.trim() === '' ||
      !Number.isInteger(durationFromMinutes) ||
      durationFromMinutes < 0 ||
      durationFromMinutes > MAX_MINUTE_OF_DAY
    ) {
      nextFieldErrors.durationFromMinutes = 'Порог — целое число минут от 0 до 1440.';
    }

    if (parsedPricePerHour === null) {
      nextFieldErrors.pricePerHour =
        'Укажите ставку в рублях: 0 или больше, до 2 знаков после запятой.';
    }

    setFieldErrors(nextFieldErrors);
    if (Object.keys(nextFieldErrors).length > 0) {
      return;
    }
    if (parsedStartsAt === null || parsedEndsAt === null || parsedPricePerHour === null) {
      return;
    }

    setFormError(null);
    setIsSubmitting(true);
    try {
      await onSubmit({
        dayOfWeek: dayOfWeekValue === 'any' ? null : Number(dayOfWeekValue),
        startsAtMinute: parsedStartsAt,
        endsAtMinute: parsedEndsAt,
        durationFromMinutes,
        pricePerHour: parsedPricePerHour,
      });
    } catch (error) {
      setFormError(getPricingErrorMessage(error));
    } finally {
      setIsSubmitting(false);
    }
  }

  const isCreateMode = mode === 'create';
  let submitButtonLabel = 'Сохранить';
  if (isSubmitting) {
    submitButtonLabel = 'Сохранение…';
  } else if (isCreateMode) {
    submitButtonLabel = 'Создать правило';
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
        <DialogTitle>{isCreateMode ? 'Новое правило тарифа' : 'Редактировать правило'}</DialogTitle>
        <DialogDescription>
          Правило задаёт ставку за час для дня недели, окна времени и минимальной длительности
          брони.
        </DialogDescription>

        <form className="mt-lg flex flex-col gap-md" noValidate onSubmit={handleSubmit}>
          <p className="rounded-control bg-muted px-md py-sm text-sm text-muted-foreground">
            Специфичность: конкретный день важнее «любого дня», затем важнее больший порог
            длительности. Правила с одинаковыми днём и порогом не должны пересекаться по времени.
          </p>

          {rule?.isFallback === true ? (
            <p className="rounded-control border border-primary/30 bg-primary/5 px-md py-sm text-sm text-foreground">
              Это базовое правило зала: его можно менять целиком, но нельзя удалить. Без покрытия
              базового правила часть броней вернёт ошибку «нет подходящего тарифа».
            </p>
          ) : null}

          <Field name="ruleDayOfWeek">
            <FieldLabel>День недели</FieldLabel>
            <Select
              items={DAY_OF_WEEK_OPTIONS}
              value={dayOfWeekValue}
              onValueChange={(nextValue) => {
                if (typeof nextValue === 'string') {
                  setDayOfWeekValue(nextValue);
                }
              }}
            >
              <SelectTrigger aria-label="День недели">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {DAY_OF_WEEK_OPTIONS.map((dayOption) => (
                  <SelectItem key={dayOption.value} value={dayOption.value}>
                    {dayOption.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>

          <div className="grid gap-md sm:grid-cols-2">
            <Field name="ruleStartsAt">
              <FieldLabel>Начало окна</FieldLabel>
              <Input
                name="ruleStartsAt"
                inputMode="numeric"
                placeholder="10:00"
                value={startsAtText}
                aria-invalid={fieldErrors.startsAt !== undefined}
                onChange={(event) => {
                  setStartsAtText(event.target.value);
                  if (fieldErrors.startsAt !== undefined) {
                    setFieldErrors({ ...fieldErrors, startsAt: undefined });
                  }
                }}
              />
              {fieldErrors.startsAt === undefined ? null : (
                <FieldError>{fieldErrors.startsAt}</FieldError>
              )}
            </Field>

            <Field name="ruleEndsAt">
              <FieldLabel>Окончание окна</FieldLabel>
              <Input
                name="ruleEndsAt"
                inputMode="numeric"
                placeholder="14:00"
                value={endsAtText}
                aria-invalid={fieldErrors.endsAt !== undefined}
                onChange={(event) => {
                  setEndsAtText(event.target.value);
                  if (fieldErrors.endsAt !== undefined) {
                    setFieldErrors({ ...fieldErrors, endsAt: undefined });
                  }
                }}
              />
              {fieldErrors.endsAt === undefined ? null : (
                <FieldError>{fieldErrors.endsAt}</FieldError>
              )}
            </Field>
          </div>
          <FieldDescription>
            Окно полуоткрытое: [начало, окончание). 24:00 — полночь конца дня. Время — в таймзоне
            бизнеса.
          </FieldDescription>

          <div className="grid gap-md sm:grid-cols-2">
            <Field name="ruleDurationFrom">
              <FieldLabel>Порог длительности, мин</FieldLabel>
              <Input
                name="ruleDurationFrom"
                type="number"
                min={0}
                max={1440}
                inputMode="numeric"
                value={durationFromText}
                aria-invalid={fieldErrors.durationFromMinutes !== undefined}
                onChange={(event) => {
                  setDurationFromText(event.target.value);
                  if (fieldErrors.durationFromMinutes !== undefined) {
                    setFieldErrors({ ...fieldErrors, durationFromMinutes: undefined });
                  }
                }}
              />
              <FieldDescription>
                0 — правило действует для броней любой длительности; например, 180 — от 3 часов.
              </FieldDescription>
              {fieldErrors.durationFromMinutes === undefined ? null : (
                <FieldError>{fieldErrors.durationFromMinutes}</FieldError>
              )}
            </Field>

            <Field name="rulePricePerHour">
              <FieldLabel>Ставка, ₽/час</FieldLabel>
              <Input
                name="rulePricePerHour"
                inputMode="decimal"
                placeholder="1500"
                value={pricePerHourText}
                aria-invalid={fieldErrors.pricePerHour !== undefined}
                onChange={(event) => {
                  setPricePerHourText(event.target.value);
                  if (fieldErrors.pricePerHour !== undefined) {
                    setFieldErrors({ ...fieldErrors, pricePerHour: undefined });
                  }
                }}
              />
              <FieldDescription>
                {parsedPricePerHour === null
                  ? 'Например, 1500 или 0 для бесплатного интервала.'
                  : `Ставка: ${formatKopecksAsRubles(parsedPricePerHour)} в час.`}
              </FieldDescription>
              {fieldErrors.pricePerHour === undefined ? null : (
                <FieldError>{fieldErrors.pricePerHour}</FieldError>
              )}
            </Field>
          </div>

          {formError === null ? null : (
            <p
              role="alert"
              className="rounded-control border border-destructive/30 bg-card px-md py-sm text-sm text-destructive"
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
