import type { Booking } from '@booking/contracts';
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
import { getBookingErrorMessage } from './booking-error-messages';
import { formatDurationLabel, getBookingDurationMinutes } from './booking-format';
import { useCancelBooking } from './queries';

/**
 * Props of {@link BookingCancelDialog}.
 *
 * @remarks See {@link http://localhost:3002/docs/features/admin-calendar#dialogs | Booking dialogs}.
 */
export interface BookingCancelDialogProps {
  readonly open: boolean;
  readonly businessId: string;
  readonly businessTimeZone: string;
  readonly hallName: string;
  readonly booking: Booking;
  readonly onOpenChange: (open: boolean) => void;
}

/**
 * Controlled confirmation dialog that cancels a confirmed booking with an optional reason.
 *
 * @param props - Booking to cancel, business timezone, hall name and close callback.
 * @returns Dialog with an optional reason field and a destructive confirm button.
 * @remarks On success invalidates bookings and availability, so the freed slot becomes clickable again. See {@link http://localhost:3002/docs/features/admin-calendar#dialogs | Booking dialogs}.
 */
export function BookingCancelDialog({
  open,
  businessId,
  businessTimeZone,
  hallName,
  booking,
  onOpenChange,
}: BookingCancelDialogProps) {
  const cancelBookingMutation = useCancelBooking(businessId);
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
      await cancelBookingMutation.mutateAsync({
        bookingId: booking.id,
        cancelInput: trimmedReason === '' ? {} : { reason: trimmedReason },
      });
      toast('Бронь отменена', { description: 'Слот снова свободен для новых броней.' });
      onOpenChange(false);
    } catch (error) {
      setFormError(getBookingErrorMessage(error));
    }
  }

  const isSubmitting = cancelBookingMutation.isPending;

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
          Бронь {booking.clientName} ({booking.clientPhone}) в зале «{hallName}» на{' '}
          {formatLocalIntervalInTimeZone(booking.startsAt, booking.endsAt, businessTimeZone)} (
          {formatDurationLabel(getBookingDurationMinutes(booking))}) будет отменена, а время снова
          станет свободным. История брони сохранится.
        </DialogDescription>

        <form className="mt-lg flex flex-col gap-md" noValidate onSubmit={handleSubmit}>
          <Field name="cancelReason">
            <FieldLabel>Причина отмены (необязательно)</FieldLabel>
            <textarea
              name="cancelReason"
              rows={2}
              maxLength={500}
              value={reason}
              placeholder="Например, клиент попросил перенести"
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
