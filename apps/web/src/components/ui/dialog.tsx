import {
  Dialog as UiDialog,
  DialogBackdrop as UiDialogBackdrop,
  DialogClose as UiDialogClose,
  DialogContent as UiDialogContent,
  DialogDescription as UiDialogDescription,
  DialogTitle as UiDialogTitle,
  DialogTrigger as UiDialogTrigger,
} from '@ui-sdk/react/dialog';
import type { ComponentProps } from 'react';
import { cn, mergeClassName } from '../../lib/cn';
import { buttonClassName } from './button';

const popupMotionClassName =
  'transition-[opacity,scale] duration-150 data-starting-style:scale-95 data-starting-style:opacity-0 data-ending-style:scale-95 data-ending-style:opacity-0 motion-reduce:transition-none';

/**
 * Root of the modal dialog; owns open state and focus management from UI SDK.
 *
 * @remarks See {@link http://localhost:3002/docs/contributing#tailwind-and-ui-sdk | Tailwind and UI SDK conventions}.
 */
export const Dialog = UiDialog;

/**
 * Button that opens the dialog.
 *
 * @param props - UI SDK DialogTrigger props.
 * @returns Styled secondary button.
 * @remarks See {@link http://localhost:3002/docs/contributing#tailwind-and-ui-sdk | Tailwind and UI SDK conventions}.
 */
export function DialogTrigger({
  className,
  ...triggerProps
}: ComponentProps<typeof UiDialogTrigger>) {
  return (
    <UiDialogTrigger
      {...triggerProps}
      className={mergeClassName(buttonClassName({ variant: 'secondary' }), className)}
    />
  );
}

/**
 * Dimmed backdrop rendered behind the dialog content.
 *
 * @param props - UI SDK DialogBackdrop props.
 * @returns Styled backdrop element.
 * @remarks See {@link http://localhost:3002/docs/contributing#tailwind-and-ui-sdk | Tailwind and UI SDK conventions}.
 */
export function DialogBackdrop({
  className,
  ...backdropProps
}: ComponentProps<typeof UiDialogBackdrop>) {
  return (
    <UiDialogBackdrop
      {...backdropProps}
      className={mergeClassName(
        'fixed inset-0 z-40 bg-foreground/40 transition-opacity duration-150 data-starting-style:opacity-0 data-ending-style:opacity-0 motion-reduce:transition-none',
        className,
      )}
    />
  );
}

/**
 * Centered dialog surface with enter and exit transitions.
 *
 * @param props - UI SDK DialogContent props.
 * @returns Styled dialog content element.
 * @remarks See {@link http://localhost:3002/docs/contributing#tailwind-and-ui-sdk | Tailwind and UI SDK conventions}.
 */
export function DialogContent({
  className,
  ...contentProps
}: ComponentProps<typeof UiDialogContent>) {
  return (
    <UiDialogContent
      {...contentProps}
      className={mergeClassName(
        cn(
          'fixed top-1/2 left-1/2 z-50 max-h-[90vh] w-[min(92vw,32rem)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-card border border-border bg-card p-lg text-card-foreground shadow-xl',
          popupMotionClassName,
        ),
        className,
      )}
    />
  );
}

/**
 * Accessible title that names the dialog.
 *
 * @param props - UI SDK DialogTitle props.
 * @returns Styled heading element.
 * @remarks See {@link http://localhost:3002/docs/contributing#tailwind-and-ui-sdk | Tailwind and UI SDK conventions}.
 */
export function DialogTitle({ className, ...titleProps }: ComponentProps<typeof UiDialogTitle>) {
  return (
    <UiDialogTitle
      {...titleProps}
      className={mergeClassName('text-lg font-semibold text-foreground', className)}
    />
  );
}

/**
 * Supporting description rendered under the dialog title.
 *
 * @param props - UI SDK DialogDescription props.
 * @returns Styled description element.
 * @remarks See {@link http://localhost:3002/docs/contributing#tailwind-and-ui-sdk | Tailwind and UI SDK conventions}.
 */
export function DialogDescription({
  className,
  ...descriptionProps
}: ComponentProps<typeof UiDialogDescription>) {
  return (
    <UiDialogDescription
      {...descriptionProps}
      className={mergeClassName('mt-1 text-sm text-muted-foreground', className)}
    />
  );
}

/**
 * Button that closes the dialog; `value="confirm"` marks the confirming answer.
 *
 * @param props - UI SDK DialogClose props.
 * @returns Styled secondary button.
 * @remarks See {@link http://localhost:3002/docs/contributing#tailwind-and-ui-sdk | Tailwind and UI SDK conventions}.
 */
export function DialogClose({ className, ...closeProps }: ComponentProps<typeof UiDialogClose>) {
  return (
    <UiDialogClose
      {...closeProps}
      className={mergeClassName(buttonClassName({ variant: 'secondary', size: 'sm' }), className)}
    />
  );
}
