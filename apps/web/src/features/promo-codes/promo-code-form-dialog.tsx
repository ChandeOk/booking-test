import { type DiscountType, type PromoCode, promoCodeValueSchema } from '@booking/contracts';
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
import { formatKopecksAsRublesInput, parseRublesToKopecks } from '../../lib/money';
import { getPromoCodeErrorMessage } from './promo-error-messages';
import { localDateTimeInputToIso, promoInstantToLocalDateTimeInput } from './promo-format';

/**
 * Values submitted by {@link PromoCodeFormDialog}.
 *
 * @remarks Matches both `createPromoCodeSchema` and `updatePromoCodeSchema`; amounts are in kopecks and timestamps are UTC ISO strings. See {@link http://localhost:3002/docs/features/promo-codes#model | Promo code model}.
 */
export interface PromoCodeFormSubmission {
  readonly code: string;
  readonly discountType: DiscountType;
  readonly discountValue: number;
  readonly validFrom: string | null;
  readonly validTo: string | null;
  readonly maxUses: number | null;
  readonly minBookingAmount: number | null;
  readonly isActive: boolean;
}

/**
 * Props of {@link PromoCodeFormDialog}.
 *
 * @remarks See {@link http://localhost:3002/docs/features/promo-codes#frontend | Promo codes frontend}.
 */
export interface PromoCodeFormDialogProps {
  readonly open: boolean;
  readonly mode: 'create' | 'edit';
  readonly businessTimeZone: string;
  readonly promoCode?: PromoCode;
  readonly onOpenChange: (open: boolean) => void;
  readonly onSubmit: (submission: PromoCodeFormSubmission) => Promise<void>;
}

interface PromoCodeFormFieldErrors {
  code?: string;
  discountValue?: string;
  validFrom?: string;
  validTo?: string;
  maxUses?: string;
  minBookingAmount?: string;
}

const DISCOUNT_TYPE_OPTIONS: { readonly value: DiscountType; readonly label: string }[] = [
  { value: 'percent', label: 'Процент (%)' },
  { value: 'fixed', label: 'Фиксированная сумма (₽)' },
];

function buildDiscountValueText(promoCode: PromoCode | undefined): string {
  if (promoCode === undefined) {
    return '';
  }
  if (promoCode.discountType === 'percent') {
    return String(promoCode.discountValue);
  }
  return formatKopecksAsRublesInput(promoCode.discountValue);
}

function buildMaxUsesText(promoCode: PromoCode | undefined): string {
  if (promoCode === undefined || promoCode.maxUses === null) {
    return '';
  }
  return String(promoCode.maxUses);
}

function buildMinBookingAmountText(promoCode: PromoCode | undefined): string {
  if (promoCode === undefined || promoCode.minBookingAmount === null) {
    return '';
  }
  return formatKopecksAsRublesInput(promoCode.minBookingAmount);
}

/**
 * Controlled dialog with the create/edit form of a promo code.
 *
 * @param props - Open state, mode, business timezone, edited promo code, close callback and async submit callback.
 * @returns Dialog with code, discount type/value, optional validity window, usage limit, minimum amount and activity fields.
 * @remarks Validates fields locally (code format via `promoCodeValueSchema`, percent 1–100, positive ruble amounts, `validTo > validFrom`); API errors (`PROMO_CODE_TAKEN`, `PROMO_CODE_INVALID`, …) are shown via `getPromoCodeErrorMessage`. Validity inputs are interpreted in the business timezone. See {@link http://localhost:3002/docs/features/promo-codes#frontend | Promo codes frontend}.
 */
export function PromoCodeFormDialog({
  open,
  mode,
  businessTimeZone,
  promoCode,
  onOpenChange,
  onSubmit,
}: PromoCodeFormDialogProps) {
  const [codeText, setCodeText] = useState('');
  const [discountTypeValue, setDiscountTypeValue] = useState<DiscountType>('percent');
  const [discountValueText, setDiscountValueText] = useState('');
  const [validFromText, setValidFromText] = useState('');
  const [validToText, setValidToText] = useState('');
  const [maxUsesText, setMaxUsesText] = useState('');
  const [minBookingAmountText, setMinBookingAmountText] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [fieldErrors, setFieldErrors] = useState<PromoCodeFormFieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!open) {
      return;
    }
    setCodeText(promoCode?.code ?? '');
    setDiscountTypeValue(promoCode?.discountType ?? 'percent');
    setDiscountValueText(buildDiscountValueText(promoCode));
    setValidFromText(
      promoInstantToLocalDateTimeInput(promoCode?.validFrom ?? null, businessTimeZone),
    );
    setValidToText(promoInstantToLocalDateTimeInput(promoCode?.validTo ?? null, businessTimeZone));
    setMaxUsesText(buildMaxUsesText(promoCode));
    setMinBookingAmountText(buildMinBookingAmountText(promoCode));
    setIsActive(promoCode?.isActive ?? true);
    setFieldErrors({});
    setFormError(null);
  }, [open, promoCode, businessTimeZone]);

  const isCreateMode = mode === 'create';
  const isPercentDiscount = discountTypeValue === 'percent';

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const nextFieldErrors: PromoCodeFormFieldErrors = {};

    const parsedCode = promoCodeValueSchema.safeParse(codeText);
    if (!parsedCode.success) {
      nextFieldErrors.code = 'Код — от 3 до 32 латинских букв, цифр, «_» или «-».';
    }

    let discountValue: number | null = null;
    if (isPercentDiscount) {
      const trimmedPercent = discountValueText.trim();
      const parsedPercent = Number(trimmedPercent);
      if (
        /^\d+$/.test(trimmedPercent) &&
        Number.isInteger(parsedPercent) &&
        parsedPercent >= 1 &&
        parsedPercent <= 100
      ) {
        discountValue = parsedPercent;
      } else {
        nextFieldErrors.discountValue = 'Укажите целое число от 1 до 100.';
      }
    } else {
      discountValue = parseRublesToKopecks(discountValueText);
      if (discountValue === null) {
        nextFieldErrors.discountValue =
          'Укажите сумму скидки в рублях больше 0, до 2 знаков после запятой.';
      }
    }

    let validFrom: string | null = null;
    if (validFromText.trim() !== '') {
      validFrom = localDateTimeInputToIso(validFromText.trim(), businessTimeZone);
      if (validFrom === null) {
        nextFieldErrors.validFrom = 'Укажите корректные дату и время начала действия.';
      }
    }
    let validTo: string | null = null;
    if (validToText.trim() !== '') {
      validTo = localDateTimeInputToIso(validToText.trim(), businessTimeZone);
      if (validTo === null) {
        nextFieldErrors.validTo = 'Укажите корректные дату и время окончания действия.';
      }
    }
    if (
      validFrom !== null &&
      validTo !== null &&
      new Date(validFrom).getTime() >= new Date(validTo).getTime()
    ) {
      nextFieldErrors.validTo = 'Дата окончания должна быть позже даты начала.';
    }

    let maxUses: number | null = null;
    if (maxUsesText.trim() !== '') {
      const trimmedMaxUses = maxUsesText.trim();
      const parsedMaxUses = Number(trimmedMaxUses);
      if (
        /^\d+$/.test(trimmedMaxUses) &&
        Number.isSafeInteger(parsedMaxUses) &&
        parsedMaxUses >= 1
      ) {
        maxUses = parsedMaxUses;
      } else {
        nextFieldErrors.maxUses =
          'Лимит — целое число от 1. Оставьте поле пустым для кода без лимита.';
      }
    }

    let minBookingAmount: number | null = null;
    if (minBookingAmountText.trim() !== '') {
      minBookingAmount = parseRublesToKopecks(minBookingAmountText, { allowZero: true });
      if (minBookingAmount === null) {
        nextFieldErrors.minBookingAmount =
          'Укажите сумму 0 ₽ или больше, до 2 знаков после запятой.';
      }
    }

    setFieldErrors(nextFieldErrors);
    setFormError(null);
    if (Object.keys(nextFieldErrors).length > 0) {
      return;
    }
    if (!parsedCode.success || discountValue === null) {
      return;
    }

    setIsSubmitting(true);
    try {
      await onSubmit({
        code: parsedCode.data,
        discountType: discountTypeValue,
        discountValue,
        validFrom,
        validTo,
        maxUses,
        minBookingAmount,
        isActive,
      });
    } catch (error) {
      setFormError(getPromoCodeErrorMessage(error));
    } finally {
      setIsSubmitting(false);
    }
  }

  let submitButtonLabel = 'Сохранить';
  if (isSubmitting) {
    submitButtonLabel = 'Сохранение…';
  } else if (isCreateMode) {
    submitButtonLabel = 'Создать промокод';
  }

  let discountValueLabel = 'Скидка, ₽';
  let discountValuePlaceholder = 'Например, 500';
  if (isPercentDiscount) {
    discountValueLabel = 'Скидка, %';
    discountValuePlaceholder = 'Например, 10';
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
        <DialogTitle>{isCreateMode ? 'Новый промокод' : 'Изменить промокод'}</DialogTitle>
        <DialogDescription>
          Код применяется при бронировании в админке и на публичной странице. Процентная скидка
          округляется half-up, фиксированная не превышает базовую стоимость.
        </DialogDescription>

        <form className="mt-lg flex flex-col gap-md" noValidate onSubmit={handleSubmit}>
          <div className="grid gap-md sm:grid-cols-2">
            <Field name="promoCodeCode">
              <FieldLabel>Код</FieldLabel>
              <Input
                name="promoCodeCode"
                value={codeText}
                placeholder="DEMO10"
                autoComplete="off"
                className="uppercase"
                disabled={isSubmitting}
                aria-invalid={fieldErrors.code !== undefined}
                onChange={(event) => {
                  setCodeText(event.target.value.toUpperCase());
                  if (fieldErrors.code !== undefined) {
                    setFieldErrors({ ...fieldErrors, code: undefined });
                  }
                }}
              />
              <FieldDescription>
                От 3 до 32 латинских букв, цифр, «_» или «-». Хранится в верхнем регистре.
              </FieldDescription>
              {fieldErrors.code === undefined ? null : <FieldError>{fieldErrors.code}</FieldError>}
            </Field>

            <Field name="promoCodeDiscountType">
              <FieldLabel>Тип скидки</FieldLabel>
              <Select
                items={DISCOUNT_TYPE_OPTIONS}
                value={discountTypeValue}
                disabled={isSubmitting}
                onValueChange={(nextType) => {
                  if (nextType !== 'percent' && nextType !== 'fixed') {
                    return;
                  }
                  if (nextType !== discountTypeValue) {
                    setDiscountTypeValue(nextType);
                    setDiscountValueText('');
                    setFieldErrors({ ...fieldErrors, discountValue: undefined });
                  }
                }}
              >
                <SelectTrigger aria-label="Тип скидки">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {DISCOUNT_TYPE_OPTIONS.map((discountTypeOption) => (
                    <SelectItem key={discountTypeOption.value} value={discountTypeOption.value}>
                      {discountTypeOption.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </div>

          <Field name="promoCodeDiscountValue">
            <FieldLabel>{discountValueLabel}</FieldLabel>
            <Input
              name="promoCodeDiscountValue"
              inputMode={isPercentDiscount ? 'numeric' : 'decimal'}
              placeholder={discountValuePlaceholder}
              value={discountValueText}
              disabled={isSubmitting}
              aria-invalid={fieldErrors.discountValue !== undefined}
              onChange={(event) => {
                setDiscountValueText(event.target.value);
                if (fieldErrors.discountValue !== undefined) {
                  setFieldErrors({ ...fieldErrors, discountValue: undefined });
                }
              }}
            />
            <FieldDescription>
              {isPercentDiscount
                ? 'Целое число от 1 до 100. Скидка — процент от базы с округлением до копейки вверх.'
                : 'Сумма в рублях больше 0. Скидка = min(сумма, база), итог не бывает отрицательным.'}
            </FieldDescription>
            {fieldErrors.discountValue === undefined ? null : (
              <FieldError>{fieldErrors.discountValue}</FieldError>
            )}
          </Field>

          <div className="grid gap-md sm:grid-cols-2">
            <Field name="promoCodeValidFrom">
              <FieldLabel>Действует с</FieldLabel>
              <Input
                name="promoCodeValidFrom"
                type="datetime-local"
                value={validFromText}
                disabled={isSubmitting}
                aria-invalid={fieldErrors.validFrom !== undefined}
                onChange={(event) => {
                  setValidFromText(event.target.value);
                  if (fieldErrors.validFrom !== undefined) {
                    setFieldErrors({ ...fieldErrors, validFrom: undefined });
                  }
                }}
              />
              {fieldErrors.validFrom === undefined ? null : (
                <FieldError>{fieldErrors.validFrom}</FieldError>
              )}
            </Field>

            <Field name="promoCodeValidTo">
              <FieldLabel>Действует до</FieldLabel>
              <Input
                name="promoCodeValidTo"
                type="datetime-local"
                value={validToText}
                disabled={isSubmitting}
                aria-invalid={fieldErrors.validTo !== undefined}
                onChange={(event) => {
                  setValidToText(event.target.value);
                  if (fieldErrors.validTo !== undefined) {
                    setFieldErrors({ ...fieldErrors, validTo: undefined });
                  }
                }}
              />
              {fieldErrors.validTo === undefined ? null : (
                <FieldError>{fieldErrors.validTo}</FieldError>
              )}
            </Field>
          </div>
          <FieldDescription>
            Необязательно. Время в таймзоне бизнеса ({businessTimeZone}); начало включается, момент
            окончания — нет. Пустые поля — без ограничения срока.
          </FieldDescription>

          <div className="grid gap-md sm:grid-cols-2">
            <Field name="promoCodeMaxUses">
              <FieldLabel>Лимит использований</FieldLabel>
              <Input
                name="promoCodeMaxUses"
                inputMode="numeric"
                placeholder="Без лимита"
                value={maxUsesText}
                disabled={isSubmitting}
                aria-invalid={fieldErrors.maxUses !== undefined}
                onChange={(event) => {
                  setMaxUsesText(event.target.value);
                  if (fieldErrors.maxUses !== undefined) {
                    setFieldErrors({ ...fieldErrors, maxUses: undefined });
                  }
                }}
              />
              {fieldErrors.maxUses === undefined ? null : (
                <FieldError>{fieldErrors.maxUses}</FieldError>
              )}
            </Field>

            <Field name="promoCodeMinBookingAmount">
              <FieldLabel>Минимальная сумма брони, ₽</FieldLabel>
              <Input
                name="promoCodeMinBookingAmount"
                inputMode="decimal"
                placeholder="Без ограничения"
                value={minBookingAmountText}
                disabled={isSubmitting}
                aria-invalid={fieldErrors.minBookingAmount !== undefined}
                onChange={(event) => {
                  setMinBookingAmountText(event.target.value);
                  if (fieldErrors.minBookingAmount !== undefined) {
                    setFieldErrors({ ...fieldErrors, minBookingAmount: undefined });
                  }
                }}
              />
              {fieldErrors.minBookingAmount === undefined ? null : (
                <FieldError>{fieldErrors.minBookingAmount}</FieldError>
              )}
            </Field>
          </div>
          <FieldDescription>
            Минимальная сумма сравнивается с базовой стоимостью брони до скидки. Лимит и минимум —
            необязательные ограничения.
          </FieldDescription>

          <div className="flex flex-col gap-xs">
            <label
              htmlFor="promoCodeIsActive"
              className="flex cursor-pointer items-center gap-sm text-sm font-medium text-foreground"
            >
              <input
                id="promoCodeIsActive"
                name="promoCodeIsActive"
                type="checkbox"
                className="size-4 accent-primary disabled:cursor-not-allowed"
                checked={isActive}
                disabled={isSubmitting}
                onChange={(event) => setIsActive(event.target.checked)}
              />
              Промокод активен
            </label>
            <p className="text-xs text-muted-foreground">
              Неактивный код отклоняется для новых броней; уже созданные брони сохраняют скидку при
              переносе.
            </p>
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
