import type { ClientBooking } from '@booking/contracts';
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
  FieldLabel,
  toast,
} from '../../components/ui';
import { formatLocalIntervalInTimeZone } from '../../lib/business-time';
import { getBookingErrorMessage } from '../bookings/booking-error-messages';
import { formatDurationLabel, getBookingDurationMinutes } from '../bookings/booking-format';
import { useCancelMyBooking } from './queries';

/**
 * Props of {@link ClientCancelBookingDialog}.
 *
 * @remarks See {@link http://localhost:3002/docs/features/client-account#cancel | Client cancellation}.
 */
export interface ClientCancelBookingDialogProps {
  readonly open: boolean;
  readonly booking: ClientBooking;
  readonly onOpenChange: (open: boolean) => void;
}

/**
 * Controlled confirmation dialog for cancelling an own booking from the client account.
 *
 * @param props - Booking to cancel and close callback.
 * @returns Dialog with optional reason and a destructive confirm button.
 * @remarks Calls `POST /api/me/bookings/:bookingId/cancel`; the backend rejects cancellation of started, cancelled or foreign bookings with `404 BOOKING_NOT_FOUND` / `409 INVALID_STATUS_TRANSITION`. See {@link http://localhost:3002/docs/features/client-account#cancel | Client cancellation}.
 */
export function ClientCancelBookingDialog({
  open,
  booking,
  onOpenChange,
}: ClientCancelBookingDialogProps) {
  const cancelMyBookingMutation = useCancelMyBooking();
  const [reason, setReason] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      return;
    }
    setReason('');
    setFormError(null);
  }, [open]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setFormError(null);
    try {
      const trimmedReason = reason.trim();
      await cancelMyBookingMutation.mutateAsync({
        bookingId: booking.id,
        cancelInput: trimmedReason === '' ? {} : { reason: trimmedReason },
      });
      toast('Бронь отменена', { description: 'Слот снова свободен для других клиентов.' });
      onOpenChange(false);
    } catch (error) {
      setFormError(getBookingErrorMessage(error));
    }
  }

  const isSubmitting = cancelMyBookingMutation.isPending;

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
        <DialogTitle>Отменить бронь?</DialogTitle>
        <DialogDescription>
          {booking.businessName} · {booking.hallName} ·{' '}
          {formatLocalIntervalInTimeZone(booking.startsAt, booking.endsAt, booking.timezone)} (
          {formatDurationLabel(getBookingDurationMinutes(booking))}). Отменить бронь можно только до
          её начала.
        </DialogDescription>

        <form className="mt-lg flex flex-col gap-md" noValidate onSubmit={handleSubmit}>
          <Field name="clientCancelReason">
            <FieldLabel>Причина отмены (необязательно)</FieldLabel>
            <textarea
              name="clientCancelReason"
              rows={2}
              maxLength={500}
              value={reason}
              placeholder="Например, изменились планы"
              className="w-full rounded-control border border-border bg-card px-md py-2.5 text-base text-foreground transition-colors duration-200 placeholder:text-muted-foreground focus-visible:border-primary"
              onChange={(event) => setReason(event.target.value)}
            />
            <FieldDescription>До 500 символов, попадёт в событие отмены брони.</FieldDescription>
          </Field>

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
              Назад
            </Button>
            <Button type="submit" variant="destructive" disabled={isSubmitting}>
              {isSubmitting ? 'Отменяем…' : 'Отменить бронь'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
