import { type Booking, type Hall, normalizePhoneInput } from '@booking/contracts';
import { type FormEvent, type ReactNode, useEffect, useState } from 'react';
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
  Skeleton,
  toast,
} from '../../components/ui';
import {
  buildUtcIntervalFromLocalInput,
  formatLocalIntervalInTimeZone,
  getLocalDateInTimeZone,
  getLocalMinuteOfDay,
  isValidLocalDate,
} from '../../lib/business-time';
import { formatKopecksAsRubles } from '../../lib/money';
import { formatRussianPhoneInput } from '../auth/phone-format';
import { formatMinuteOfDay, parseTimeOfDay } from '../halls/schedule-time';
import { getPricingErrorMessage } from '../pricing/pricing-error-messages';
import { usePricingQuote } from '../pricing/queries';
import { PromoCodeField } from '../promo-codes/promo-code-field';
import {
  getPromoCodeRejectionMessage,
  isPromoCodeError,
} from '../promo-codes/promo-error-messages';
import { usePromoCodes } from '../promo-codes/queries';
import { useAppliedPromoCode } from '../promo-codes/use-applied-promo-code';
import { getBookingErrorMessage } from './booking-error-messages';
import {
  BOOKING_DURATION_OPTIONS,
  formatDurationLabel,
  getBookingDurationMinutes,
} from './booking-format';
import { useCreateBooking, useRescheduleBooking, useRescheduleQuote } from './queries';

/**
 * Values pre-filled when a free calendar slot is clicked.
 *
 * @remarks See {@link http://localhost:3002/docs/features/admin-calendar#dialogs | Booking dialogs}.
 */
export interface BookingFormPrefill {
  readonly hallId: string;
  readonly localDate: string;
  readonly startsAtMinute: number;
}

/**
 * Props of {@link BookingFormDialog}.
 *
 * @remarks See {@link http://localhost:3002/docs/features/admin-calendar#dialogs | Booking dialogs}.
 */
export interface BookingFormDialogProps {
  readonly open: boolean;
  readonly mode: 'create' | 'reschedule';
  readonly businessId: string;
  readonly businessTimeZone: string;
  readonly halls: readonly Hall[];
  readonly prefill?: BookingFormPrefill | null;
  readonly booking?: Booking;
  readonly onOpenChange: (open: boolean) => void;
}

interface BookingFormFieldErrors {
  clientName?: string;
  clientPhone?: string;
  time?: string;
}

/**
 * Controlled dialog for creating a booking or rescheduling an existing one.
 *
 * @param props - Mode, business/hall context, prefill or edited booking and close callback.
 * @returns Dialog with date, start time, duration, optional client fields, promo code field and live quote preview.
 * @remarks In create mode the price comes from `usePricingQuote` (`POST /api/businesses/:businessId/pricing/quote`)
 * with the applied `promoCode`; an inapplicable code is dropped with an explanatory message and the base quote is
 * requested again. The client phone is masked as `+7 (900) 000-00-00` and normalized to `+7XXXXXXXXXX` before sending.
 * In reschedule mode the price comes from `useRescheduleQuote`
 * (`POST /api/businesses/:businessId/bookings/:bookingId/quote`), which recalculates the locked promo code of the
 * booking without re-checking its eligibility; the code is shown read-only. `409 BOOKING_SLOT_TAKEN` is shown in the
 * dialog and triggers a calendar refresh via the mutation hook. See
 * {@link http://localhost:3002/docs/features/admin-calendar#dialogs | Booking dialogs} and
 * {@link http://localhost:3002/docs/features/promo-codes#frontend | Promo codes frontend}.
 */
export function BookingFormDialog({
  open,
  mode,
  businessId,
  businessTimeZone,
  halls,
  prefill,
  booking,
  onOpenChange,
}: BookingFormDialogProps) {
  const createBookingMutation = useCreateBooking(businessId);
  const rescheduleBookingMutation = useRescheduleBooking(businessId);
  const isCreateMode = mode === 'create';
  const promoCodesQuery = usePromoCodes(businessId);
  const {
    promoCodeInput,
    setPromoCodeInput,
    appliedPromoCode,
    promoError,
    applyPromoCode,
    clearPromoCode,
    resetPromoCode,
    rejectPromoCode,
  } = useAppliedPromoCode();

  const [localDate, setLocalDate] = useState('');
  const [startsAtText, setStartsAtText] = useState('10:00');
  const [durationOption, setDurationOption] = useState('60');
  const [clientName, setClientName] = useState('');
  const [clientPhoneText, setClientPhoneText] = useState('+7');
  const [fieldErrors, setFieldErrors] = useState<BookingFormFieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!open) {
      return;
    }
    if (mode === 'reschedule' && booking !== undefined) {
      setLocalDate(getLocalDateInTimeZone(booking.startsAt, businessTimeZone));
      setStartsAtText(formatMinuteOfDay(getLocalMinuteOfDay(booking.startsAt, businessTimeZone)));
      setDurationOption(String(getBookingDurationMinutes(booking)));
      setClientName(booking.clientName);
      setClientPhoneText(booking.clientPhone);
    } else if (prefill !== undefined && prefill !== null) {
      setLocalDate(prefill.localDate);
      setStartsAtText(formatMinuteOfDay(prefill.startsAtMinute));
      setDurationOption('60');
      setClientName('');
      setClientPhoneText('+7');
    }
    setFieldErrors({});
    setFormError(null);
    resetPromoCode();
  }, [open, mode, booking, prefill, businessTimeZone, resetPromoCode]);

  const hallId =
    mode === 'reschedule' && booking !== undefined ? booking.hallId : (prefill?.hallId ?? '');
  const hallName = halls.find((hall) => hall.id === hallId)?.name ?? 'Зал';
  const startsAtMinute = parseTimeOfDay(startsAtText);
  const durationMinutes = Number(durationOption);
  const isLocalDateValid = isValidLocalDate(localDate, businessTimeZone);
  const quoteInterval =
    hallId === '' || !isLocalDateValid || startsAtMinute === null
      ? null
      : buildUtcIntervalFromLocalInput(
          localDate,
          startsAtMinute,
          durationMinutes,
          businessTimeZone,
        );
  const pricingQuoteQuery = usePricingQuote(
    businessId,
    hallId,
    isCreateMode ? quoteInterval : null,
    appliedPromoCode ?? undefined,
  );
  const rescheduleQuoteQuery = useRescheduleQuote(
    businessId,
    booking?.id ?? '',
    isCreateMode ? null : quoteInterval,
  );
  const quoteQuery = isCreateMode ? pricingQuoteQuery : rescheduleQuoteQuery;

  useEffect(() => {
    if (
      appliedPromoCode === null ||
      !pricingQuoteQuery.isError ||
      !isPromoCodeError(pricingQuoteQuery.error)
    ) {
      return;
    }
    rejectPromoCode(
      getPromoCodeRejectionMessage(pricingQuoteQuery.error) ?? 'Промокод не применён к этой брони.',
    );
  }, [appliedPromoCode, pricingQuoteQuery.isError, pricingQuoteQuery.error, rejectPromoCode]);

  const isRescheduleWithPromoCode = !isCreateMode && booking?.promoCodeId != null;
  const lockedPromoCode =
    booking?.promoCodeId == null
      ? null
      : (promoCodesQuery.data?.find((promoCode) => promoCode.id === booking.promoCodeId)?.code ??
        null);

  const durationOptions = [...BOOKING_DURATION_OPTIONS];
  if (!durationOptions.some((durationItem) => durationItem.value === durationOption)) {
    const numericDuration = Number(durationOption);
    if (Number.isFinite(numericDuration) && numericDuration > 0) {
      durationOptions.push({
        value: durationOption,
        label: formatDurationLabel(numericDuration),
      });
      durationOptions.sort(
        (leftOption, rightOption) => Number(leftOption.value) - Number(rightOption.value),
      );
    }
  }

  const isSubmitDisabled =
    isSubmitting ||
    quoteInterval === null ||
    quoteQuery.isFetching ||
    quoteQuery.isError ||
    quoteQuery.data === undefined;

  let submitButtonLabel = isCreateMode ? 'Создать бронь' : 'Перенести бронь';
  if (isSubmitting) {
    submitButtonLabel = isCreateMode ? 'Создаём…' : 'Переносим…';
  }

  let quotePreviewContent: ReactNode = null;
  if (quoteInterval === null) {
    quotePreviewContent = (
      <p className="text-muted-foreground">
        Укажите дату и время начала в формате ЧЧ:ММ (например, 10:00), чтобы рассчитать стоимость.
      </p>
    );
  } else if (quoteQuery.isFetching) {
    quotePreviewContent = (
      <div role="status" aria-busy="true" className="flex flex-col gap-xs">
        <span className="sr-only">Считаем стоимость…</span>
        <Skeleton className="h-5 w-2/3" />
        <Skeleton className="h-4 w-1/2" />
      </div>
    );
  } else if (quoteQuery.isError) {
    quotePreviewContent = (
      <p role="alert" className="text-destructive">
        {getPricingErrorMessage(quoteQuery.error)}
      </p>
    );
  } else if (quoteQuery.data !== undefined) {
    const quoteData = quoteQuery.data;
    let discountLabel = 'Скидка';
    if (isCreateMode && appliedPromoCode !== null) {
      discountLabel = `Скидка по промокоду ${appliedPromoCode}`;
    }
    quotePreviewContent = (
      <>
        {quoteData.discountAmount > 0 ? (
          <dl className="flex flex-col gap-xs">
            <div className="flex items-center justify-between gap-md text-muted-foreground">
              <dt>Базовая стоимость</dt>
              <dd>{formatKopecksAsRubles(quoteData.baseAmount)}</dd>
            </div>
            <div className="flex items-center justify-between gap-md text-primary">
              <dt>{discountLabel}</dt>
              <dd>−{formatKopecksAsRubles(quoteData.discountAmount)}</dd>
            </div>
            <div className="flex items-center justify-between gap-md font-semibold text-foreground">
              <dt>Итого</dt>
              <dd>{formatKopecksAsRubles(quoteData.totalAmount)}</dd>
            </div>
          </dl>
        ) : (
          <p className="font-semibold text-foreground">
            Стоимость: {formatKopecksAsRubles(quoteData.totalAmount)}
          </p>
        )}
        <p className="mt-xs text-xs text-muted-foreground">
          {formatLocalIntervalInTimeZone(
            quoteInterval.startsAt,
            quoteInterval.endsAt,
            businessTimeZone,
          )}{' '}
          · {formatDurationLabel(quoteData.totalMinutes)}
        </p>
      </>
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const nextFieldErrors: BookingFormFieldErrors = {};
    if (isCreateMode) {
      const trimmedName = clientName.trim();
      if (trimmedName === '') {
        nextFieldErrors.clientName = 'Укажите имя клиента.';
      } else if (trimmedName.length > 120) {
        nextFieldErrors.clientName = 'Имя клиента должно быть не длиннее 120 символов.';
      }
      if (normalizePhoneInput(clientPhoneText) === null) {
        nextFieldErrors.clientPhone = 'Введите телефон в формате +7 (900) 000-00-00.';
      }
    }
    if (quoteInterval === null) {
      nextFieldErrors.time =
        startsAtMinute === null
          ? 'Укажите время начала в формате ЧЧ:ММ.'
          : 'Укажите корректную дату и время начала.';
    }
    setFieldErrors(nextFieldErrors);
    setFormError(null);
    if (Object.keys(nextFieldErrors).length > 0 || quoteInterval === null) {
      return;
    }

    setIsSubmitting(true);
    try {
      if (isCreateMode) {
        const normalizedPhone = normalizePhoneInput(clientPhoneText);
        if (normalizedPhone === null) {
          return;
        }
        const promoCodeField = appliedPromoCode === null ? {} : { promoCode: appliedPromoCode };
        const createdBooking = await createBookingMutation.mutateAsync({
          hallId,
          startsAt: quoteInterval.startsAt,
          endsAt: quoteInterval.endsAt,
          clientName: clientName.trim(),
          clientPhone: normalizedPhone,
          ...promoCodeField,
        });
        toast('Бронь создана', {
          description: `${createdBooking.clientName} · ${formatLocalIntervalInTimeZone(
            createdBooking.startsAt,
            createdBooking.endsAt,
            businessTimeZone,
          )}`,
        });
      } else if (booking !== undefined) {
        await rescheduleBookingMutation.mutateAsync({
          bookingId: booking.id,
          rescheduleInput: { startsAt: quoteInterval.startsAt, endsAt: quoteInterval.endsAt },
        });
        toast('Бронь перенесена', {
          description: formatLocalIntervalInTimeZone(
            quoteInterval.startsAt,
            quoteInterval.endsAt,
            businessTimeZone,
          ),
        });
      }
      onOpenChange(false);
    } catch (error) {
      setFormError(getBookingErrorMessage(error));
    } finally {
      setIsSubmitting(false);
    }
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
        <DialogTitle>{isCreateMode ? 'Новая бронь' : 'Перенести бронь'}</DialogTitle>
        <DialogDescription>
          {isCreateMode
            ? 'Зал и время предзаполнены по клику на свободный слот. Проверьте интервал и укажите клиента.'
            : 'Выберите новые дату, время начала и длительность — стоимость пересчитается автоматически.'}
        </DialogDescription>

        <form className="mt-lg flex flex-col gap-md" noValidate onSubmit={handleSubmit}>
          <div className="rounded-control bg-muted px-md py-sm text-sm text-muted-foreground">
            Зал: <span className="font-semibold text-foreground">{hallName}</span> · время в
            таймзоне {businessTimeZone}
            {isCreateMode ? null : (
              <>
                {' '}
                · клиент:{' '}
                <span className="font-semibold text-foreground">{booking?.clientName}</span>{' '}
                {booking?.clientPhone}
              </>
            )}
          </div>

          <div className="grid gap-md sm:grid-cols-2">
            <Field name="bookingDate">
              <FieldLabel>Дата</FieldLabel>
              <Input
                name="bookingDate"
                type="date"
                value={localDate}
                disabled={isSubmitting}
                aria-invalid={localDate !== '' && !isLocalDateValid}
                onChange={(event) => {
                  setLocalDate(event.target.value);
                  if (fieldErrors.time !== undefined) {
                    setFieldErrors({ ...fieldErrors, time: undefined });
                  }
                }}
              />
            </Field>

            <Field name="bookingStartTime">
              <FieldLabel>Начало, ЧЧ:ММ</FieldLabel>
              <Input
                name="bookingStartTime"
                inputMode="numeric"
                placeholder="10:00"
                value={startsAtText}
                disabled={isSubmitting}
                aria-invalid={
                  fieldErrors.time !== undefined ||
                  (startsAtText.trim() !== '' && startsAtMinute === null)
                }
                onChange={(event) => {
                  setStartsAtText(event.target.value);
                  if (fieldErrors.time !== undefined) {
                    setFieldErrors({ ...fieldErrors, time: undefined });
                  }
                }}
              />
            </Field>
          </div>

          <Field name="bookingDuration">
            <FieldLabel>Длительность</FieldLabel>
            <Select
              items={durationOptions}
              value={durationOption}
              disabled={isSubmitting}
              onValueChange={(nextDuration) => {
                if (typeof nextDuration === 'string') {
                  setDurationOption(nextDuration);
                }
              }}
            >
              <SelectTrigger aria-label="Длительность брони">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {durationOptions.map((durationItem) => (
                  <SelectItem key={durationItem.value} value={durationItem.value}>
                    {durationItem.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <FieldDescription>
              От 30 минут до 24 часов; интервал полуоткрытый — окончание может совпадать с началом
              следующей брони.
            </FieldDescription>
            {fieldErrors.time === undefined ? null : <FieldError>{fieldErrors.time}</FieldError>}
          </Field>

          {isCreateMode ? (
            <div className="grid gap-md sm:grid-cols-2">
              <Field name="bookingClientName">
                <FieldLabel>Имя клиента</FieldLabel>
                <Input
                  name="bookingClientName"
                  value={clientName}
                  placeholder="Например, Анна"
                  disabled={isSubmitting}
                  aria-invalid={fieldErrors.clientName !== undefined}
                  onChange={(event) => {
                    setClientName(event.target.value);
                    if (fieldErrors.clientName !== undefined) {
                      setFieldErrors({ ...fieldErrors, clientName: undefined });
                    }
                  }}
                />
                {fieldErrors.clientName === undefined ? null : (
                  <FieldError>{fieldErrors.clientName}</FieldError>
                )}
              </Field>

              <Field name="bookingClientPhone">
                <FieldLabel>Телефон клиента</FieldLabel>
                <Input
                  name="bookingClientPhone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  placeholder="+7 (900) 000-00-00"
                  value={clientPhoneText}
                  disabled={isSubmitting}
                  aria-invalid={fieldErrors.clientPhone !== undefined}
                  onChange={(event) => {
                    setClientPhoneText(formatRussianPhoneInput(event.target.value));
                    if (fieldErrors.clientPhone !== undefined) {
                      setFieldErrors({ ...fieldErrors, clientPhone: undefined });
                    }
                  }}
                />
                {fieldErrors.clientPhone === undefined ? null : (
                  <FieldError>{fieldErrors.clientPhone}</FieldError>
                )}
              </Field>
            </div>
          ) : null}

          {isCreateMode ? (
            <PromoCodeField
              inputName="bookingPromoCode"
              promoCodeInput={promoCodeInput}
              appliedPromoCode={appliedPromoCode}
              promoError={promoError}
              disabled={isSubmitting}
              onPromoCodeInputChange={setPromoCodeInput}
              onApply={applyPromoCode}
              onClear={clearPromoCode}
            />
          ) : null}

          {isRescheduleWithPromoCode ? (
            <Field name="bookingLockedPromoCode">
              <FieldLabel>Промокод</FieldLabel>
              <Input
                name="bookingLockedPromoCode"
                value={lockedPromoCode ?? 'Закреплён за бронью'}
                readOnly
                disabled
              />
              <FieldDescription>
                Код закреплён за бронью: скидка пересчитается от новой стоимости без повторной
                проверки срока, лимита и минимальной суммы.
              </FieldDescription>
            </Field>
          ) : null}

          <div className="rounded-control border border-border bg-background px-md py-3 text-sm">
            {quotePreviewContent}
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
            <Button type="submit" disabled={isSubmitDisabled}>
              {submitButtonLabel}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
