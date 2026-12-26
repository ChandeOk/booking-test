import {
  OTPInput as UiOTPInput,
  OTPInputGroup as UiOTPInputGroup,
  OTPInputSlot as UiOTPInputSlot,
} from '@ui-sdk/react/otp-input';
import type { ComponentProps } from 'react';
import { mergeClassName } from '../../lib/cn';

/**
 * Root of the one-time-code input (UI SDK OTP Input): hidden native input plus visual slots, paste and autofill support.
 *
 * @param props - UI SDK OTPInput props (`value`, `onValueChange`, `maxLength`, `pattern`, `name`, `aria-label`, …).
 * @returns Root element of the OTP input.
 * @remarks See {@link http://localhost:3002/docs/contributing#tailwind-and-ui-sdk | Tailwind and UI SDK conventions}.
 */
export function OtpInput({ className, ...inputProps }: ComponentProps<typeof UiOTPInput>) {
  return <UiOTPInput {...inputProps} className={mergeClassName('', className)} />;
}

/**
 * Row of OTP code slots.
 *
 * @param props - UI SDK OTPInputGroup props.
 * @returns Styled group element.
 * @remarks See {@link http://localhost:3002/docs/contributing#tailwind-and-ui-sdk | Tailwind and UI SDK conventions}.
 */
export function OtpInputGroup({
  className,
  ...groupProps
}: ComponentProps<typeof UiOTPInputGroup>) {
  return (
    <UiOTPInputGroup
      {...groupProps}
      className={mergeClassName('flex items-center gap-sm', className)}
    />
  );
}

/**
 * Single character slot of the OTP code with active, caret and disabled states.
 *
 * @param props - UI SDK OTPInputSlot props (`index` required).
 * @returns Styled slot element.
 * @remarks See {@link http://localhost:3002/docs/contributing#tailwind-and-ui-sdk | Tailwind and UI SDK conventions}.
 */
export function OtpInputSlot({ className, ...slotProps }: ComponentProps<typeof UiOTPInputSlot>) {
  return (
    <UiOTPInputSlot
      {...slotProps}
      className={mergeClassName(
        'relative flex size-12 items-center justify-center rounded-control border border-border bg-card text-xl font-semibold text-foreground transition-colors duration-200 data-active:border-primary data-active:ring-2 data-active:ring-ring/30 data-fake-caret:after:absolute data-fake-caret:after:h-6 data-fake-caret:after:w-0.5 data-fake-caret:after:animate-pulse data-fake-caret:after:bg-primary data-disabled:opacity-50',
        className,
      )}
    />
  );
}
