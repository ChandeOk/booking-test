import type { AuthSession, Booking } from '@booking/contracts';
import { normalizePhoneInput } from '@booking/contracts';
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
  OtpInput,
  OtpInputGroup,
  OtpInputSlot,
  toast,
} from '../../components/ui';
import { formatLocalIntervalInTimeZone } from '../../lib/business-time';
import { formatKopecksAsRubles } from '../../lib/money';
import { getAuthErrorMessage } from '../auth/auth-error-messages';
import { formatRussianPhoneInput } from '../auth/phone-format';
import { useRequestOtp, useVerifyOtp } from '../auth/session';
import { getBookingErrorMessage } from '../bookings/booking-error-messages';
import { formatDurationLabel } from '../bookings/booking-format';
import { useCreatePublicBooking } from './queries';

type CheckoutStep = 'details' | 'otp' | 'confirm';

/**
 * Props of {@link PublicBookingCheckoutDialog}.
 *
 * @remarks See {@link http://localhost:3002/docs/features/public-booking#checkout | Public booking checkout}.
 */
export interface PublicBookingCheckoutDialogProps {
  readonly slug: string;
  readonly businessName: string;
  readonly hallId: string;
  readonly hallName: string;
  readonly businessTimeZone: string;
  readonly quoteInterval: { readonly startsAt: string; readonly endsAt: string };
  readonly quoteBaseAmount: number;
  readonly quoteDiscountAmount: number;
  readonly quoteTotalAmount: number;
  readonly quoteTotalMinutes: number;
  readonly appliedPromoCode: string | null;
  readonly authSession: AuthSession | null;
  readonly onOpenChange: (open: boolean) => void;
  readonly onBooked: (booking: Booking) => void;
}

interface CheckoutFieldErrors {
  clientName?: string;
  phone?: string;
  code?: string;
}

/**
 * Multi-step checkout dialog of the public booking page: client name and phone → inline OTP code
 * (when not signed in) → confirmation with the final price.
 *
 * @param props - Selected interval, quote totals, applied promo code, auth session and callbacks.
 * @returns Dialog with details, inline OTP (test code `0000`) and confirmation steps.
 * @remarks An authenticated client goes straight to the confirmation step with the phone taken from the session; an anonymous visitor confirms the phone with an inline OTP flow without leaving `/book/<slug>` (after `verify` the session cookie and Query cache are updated). The booking is created by `useCreatePublicBooking` with the applied `promoCode`; the confirmation step shows the base amount, the discount and the total. `409 BOOKING_SLOT_TAKEN` and promo code errors are shown in the dialog; a slot conflict refreshes availability. See {@link http://localhost:3002/docs/features/public-booking#checkout | Public booking checkout} and {@link http://localhost:3002/docs/features/promo-codes#frontend | Promo codes frontend}.
 */
export function PublicBookingCheckoutDialog({
  slug,
  businessName,
  hallId,
  hallName,
  businessTimeZone,
  quoteInterval,
  quoteBaseAmount,
  quoteDiscountAmount,
  quoteTotalAmount,
  quoteTotalMinutes,
  appliedPromoCode,
  authSession,
  onOpenChange,
  onBooked,
}: PublicBookingCheckoutDialogProps) {
  const requestOtpMutation = useRequestOtp();
  const verifyOtpMutation = useVerifyOtp();
  const createPublicBookingMutation = useCreatePublicBooking(slug);

  const [step, setStep] = useState<CheckoutStep>(authSession !== null ? 'confirm' : 'details');
  const [clientName, setClientName] = useState(authSession?.user.name ?? '');
  const [phoneText, setPhoneText] = useState('+7');
  const [otpPhone, setOtpPhone] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [resendSecondsLeft, setResendSecondsLeft] = useState(0);
  const [fieldErrors, setFieldErrors] = useState<CheckoutFieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (resendSecondsLeft <= 0) {
      return;
    }
    const timerId = window.setTimeout(() => {
      setResendSecondsLeft((secondsLeft) => Math.max(0, secondsLeft - 1));
    }, 1000);
    return () => window.clearTimeout(timerId);
  }, [resendSecondsLeft]);

  const isBusy = isSubmitting || requestOtpMutation.isPending || verifyOtpMutation.isPending;
  const confirmedPhone = authSession?.user.phone ?? otpPhone;
  const intervalLabel = formatLocalIntervalInTimeZone(
    quoteInterval.startsAt,
    quoteInterval.endsAt,
    businessTimeZone,
  );

  async function handleDetailsSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const nextFieldErrors: CheckoutFieldErrors = {};
    const trimmedName = clientName.trim();
    if (trimmedName === '') {
      nextFieldErrors.clientName = 'Укажите имя.';
    } else if (trimmedName.length > 120) {
      nextFieldErrors.clientName = 'Имя должно быть не длиннее 120 символов.';
    }
    const normalizedPhone = normalizePhoneInput(phoneText);
    if (normalizedPhone === null) {
      nextFieldErrors.phone = 'Введите телефон в формате +7 (900) 000-00-00.';
    }
    setFieldErrors(nextFieldErrors);
    setFormError(null);
    if (Object.keys(nextFieldErrors).length > 0 || normalizedPhone === null) {
      return;
    }
    setClientName(trimmedName);
    try {
      const otpResponse = await requestOtpMutation.mutateAsync(normalizedPhone);
      setOtpPhone(normalizedPhone);
      setCode('');
      setResendSecondsLeft(otpResponse.resendAfterSeconds);
      setStep('otp');
    } catch (error) {
      setFieldErrors({ phone: getAuthErrorMessage(error) });
    }
  }

  async function handleResend(): Promise<void> {
    if (otpPhone === null || resendSecondsLeft > 0) {
      return;
    }
    setFieldErrors({});
    try {
      const otpResponse = await requestOtpMutation.mutateAsync(otpPhone);
      setResendSecondsLeft(otpResponse.resendAfterSeconds);
    } catch (error) {
      setFieldErrors({ code: getAuthErrorMessage(error) });
    }
  }

  async function handleOtpSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (otpPhone === null) {
      setStep('details');
      return;
    }
    if (code.length !== 4) {
      setFieldErrors({ code: 'Введите все 4 цифры кода. В прототипе тестовый код — 0000.' });
      return;
    }
    setFieldErrors({});
    setFormError(null);
    try {
      await verifyOtpMutation.mutateAsync({ phone: otpPhone, code });
      setStep('confirm');
    } catch (error) {
      setFieldErrors({ code: getAuthErrorMessage(error) });
    }
  }

  async function handleConfirmSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const trimmedName = clientName.trim();
    if (trimmedName === '') {
      setFieldErrors({ clientName: 'Укажите имя клиента.' });
      return;
    }
    if (trimmedName.length > 120) {
      setFieldErrors({ clientName: 'Имя должно быть не длиннее 120 символов.' });
      return;
    }
    if (confirmedPhone === null) {
      setStep('details');
      return;
    }
    setFieldErrors({});
    setFormError(null);
    setIsSubmitting(true);
    try {
      const promoCodeField = appliedPromoCode === null ? {} : { promoCode: appliedPromoCode };
      const createdBooking = await createPublicBookingMutation.mutateAsync({
        hallId,
        startsAt: quoteInterval.startsAt,
        endsAt: quoteInterval.endsAt,
        clientName: trimmedName,
        ...promoCodeField,
      });
      toast('Бронь подтверждена', { description: `${hallName} · ${intervalLabel}` });
      onBooked(createdBooking);
    } catch (error) {
      setFormError(getBookingErrorMessage(error));
    } finally {
      setIsSubmitting(false);
    }
  }

  let dialogTitle = 'Оформление брони';
  if (step === 'otp') {
    dialogTitle = 'Подтвердите телефон';
  } else if (step === 'confirm') {
    dialogTitle = 'Подтверждение брони';
  }

  let stepContent: ReactNode = null;
  if (step === 'details') {
    stepContent = (
      <form className="mt-lg flex flex-col gap-md" noValidate onSubmit={handleDetailsSubmit}>
        <Field name="checkoutClientName">
          <FieldLabel>Ваше имя</FieldLabel>
          <Input
            name="checkoutClientName"
            value={clientName}
            placeholder="Например, Анна"
            autoFocus
            disabled={isBusy}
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

        <Field name="checkoutClientPhone">
          <FieldLabel>Телефон</FieldLabel>
          <Input
            name="checkoutClientPhone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder="+7 (900) 000-00-00"
            value={phoneText}
            disabled={isBusy}
            aria-invalid={fieldErrors.phone !== undefined}
            onChange={(event) => {
              setPhoneText(formatRussianPhoneInput(event.target.value));
              if (fieldErrors.phone !== undefined) {
                setFieldErrors({ ...fieldErrors, phone: undefined });
              }
            }}
          />
          <FieldDescription>
            Отправим код подтверждения. В прототипе тестовый код — 0000; после входа вы останетесь
            на этой странице.
          </FieldDescription>
          {fieldErrors.phone === undefined ? null : <FieldError>{fieldErrors.phone}</FieldError>}
        </Field>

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
            disabled={isBusy}
            onClick={() => onOpenChange(false)}
          >
            Отмена
          </Button>
          <Button type="submit" disabled={isBusy}>
            {requestOtpMutation.isPending ? 'Отправляем код…' : 'Получить код'}
          </Button>
        </div>
      </form>
    );
  } else if (step === 'otp') {
    stepContent = (
      <form className="mt-lg flex flex-col gap-md" noValidate onSubmit={handleOtpSubmit}>
        <p className="text-sm text-muted-foreground">
          Код отправлен на номер <span className="font-semibold text-foreground">{otpPhone}</span>.
          В прототипе тестовый код — <span className="font-semibold text-foreground">0000</span>.
        </p>

        <OtpInput
          value={code}
          onValueChange={(nextCode) => {
            setCode(nextCode);
            if (fieldErrors.code !== undefined) {
              setFieldErrors({ ...fieldErrors, code: undefined });
            }
          }}
          maxLength={4}
          pattern="digits"
          name="publicBookingCode"
          aria-label="Код подтверждения из 4 цифр"
          autoFocus
        >
          <OtpInputGroup>
            <OtpInputSlot index={0} />
            <OtpInputSlot index={1} />
            <OtpInputSlot index={2} />
            <OtpInputSlot index={3} />
          </OtpInputGroup>
        </OtpInput>

        {fieldErrors.code === undefined ? null : <FieldError>{fieldErrors.code}</FieldError>}

        {formError === null ? null : (
          <p
            role="alert"
            className="rounded-control border border-destructive/30 bg-card px-md py-sm text-sm text-destructive"
          >
            {formError}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-sm">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={isBusy}
            onClick={() => {
              setStep('details');
              setCode('');
              setFieldErrors({});
            }}
          >
            Изменить номер
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={isBusy || resendSecondsLeft > 0}
            onClick={() => {
              void handleResend();
            }}
          >
            {resendSecondsLeft > 0
              ? `Отправить код ещё раз через ${resendSecondsLeft} с`
              : 'Отправить код ещё раз'}
          </Button>
        </div>

        <div className="flex flex-wrap justify-end gap-sm">
          <Button
            type="button"
            variant="ghost"
            disabled={isBusy}
            onClick={() => onOpenChange(false)}
          >
            Отмена
          </Button>
          <Button type="submit" disabled={isBusy}>
            {verifyOtpMutation.isPending ? 'Проверяем код…' : 'Подтвердить код'}
          </Button>
        </div>
      </form>
    );
  } else {
    stepContent = (
      <form className="mt-lg flex flex-col gap-md" noValidate onSubmit={handleConfirmSubmit}>
        <Field name="confirmClientName">
          <FieldLabel>Имя клиента</FieldLabel>
          <Input
            name="confirmClientName"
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

        <div className="rounded-control bg-muted px-md py-sm text-sm text-muted-foreground">
          Телефон подтверждён:{' '}
          <span className="font-semibold text-foreground">{confirmedPhone}</span>. Оплата на месте —
          бронь сразу занимает слот.
        </div>

        <div className="rounded-control border border-border bg-background px-md py-3 text-sm">
          <p className="text-xs font-semibold tracking-wide text-primary uppercase">Итого</p>
          <p className="mt-xs text-2xl font-bold text-foreground">
            {formatKopecksAsRubles(quoteTotalAmount)}
          </p>
          {quoteDiscountAmount > 0 ? (
            <div className="mt-xs flex flex-col gap-xs text-xs">
              <p className="flex items-center justify-between gap-md text-muted-foreground">
                <span>База</span>
                <span>{formatKopecksAsRubles(quoteBaseAmount)}</span>
              </p>
              <p className="flex items-center justify-between gap-md font-medium text-primary">
                <span>
                  {appliedPromoCode === null ? 'Скидка' : `Скидка по промокоду ${appliedPromoCode}`}
                </span>
                <span>−{formatKopecksAsRubles(quoteDiscountAmount)}</span>
              </p>
            </div>
          ) : null}
          <p className="mt-xs text-xs text-muted-foreground">
            {intervalLabel} · {formatDurationLabel(quoteTotalMinutes)} · время в таймзоне{' '}
            {businessTimeZone}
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
          <Button type="submit" disabled={isBusy}>
            {isSubmitting ? 'Бронируем…' : 'Подтвердить бронь'}
          </Button>
        </div>
      </form>
    );
  }

  return (
    <Dialog
      open
      onOpenChange={(nextOpen) => {
        if (!isBusy) {
          onOpenChange(nextOpen);
        }
      }}
    >
      <DialogBackdrop />
      <DialogContent>
        <DialogTitle>{dialogTitle}</DialogTitle>
        <DialogDescription>
          {businessName} · {hallName} · {intervalLabel} · {formatKopecksAsRubles(quoteTotalAmount)}
        </DialogDescription>
        {stepContent}
      </DialogContent>
    </Dialog>
  );
}
