import {
  Field as UiField,
  FieldDescription as UiFieldDescription,
  FieldError as UiFieldError,
  FieldLabel as UiFieldLabel,
} from '@ui-sdk/react/field';
import { Input as UiInput } from '@ui-sdk/react/input';
import type { ComponentProps } from 'react';
import { mergeClassName } from '../../lib/cn';

/**
 * Form field wrapper that connects a control to its label, description and error.
 *
 * @param props - UI SDK Field props.
 * @returns Styled field container.
 * @remarks See {@link http://localhost:3002/docs/contributing#tailwind-and-ui-sdk | Tailwind and UI SDK conventions}.
 */
export function Field({ className, ...fieldProps }: ComponentProps<typeof UiField>) {
  return <UiField {...fieldProps} className={mergeClassName('flex flex-col gap-xs', className)} />;
}

/**
 * Visible label of a form field.
 *
 * @param props - UI SDK FieldLabel props.
 * @returns Styled label element.
 * @remarks See {@link http://localhost:3002/docs/contributing#tailwind-and-ui-sdk | Tailwind and UI SDK conventions}.
 */
export function FieldLabel({ className, ...labelProps }: ComponentProps<typeof UiFieldLabel>) {
  return (
    <UiFieldLabel
      {...labelProps}
      className={mergeClassName('text-sm font-medium text-foreground', className)}
    />
  );
}

/**
 * Hint text displayed under a form control.
 *
 * @param props - UI SDK FieldDescription props.
 * @returns Styled description element.
 * @remarks See {@link http://localhost:3002/docs/contributing#tailwind-and-ui-sdk | Tailwind and UI SDK conventions}.
 */
export function FieldDescription({
  className,
  ...descriptionProps
}: ComponentProps<typeof UiFieldDescription>) {
  return (
    <UiFieldDescription
      {...descriptionProps}
      className={mergeClassName('text-sm text-muted-foreground', className)}
    />
  );
}

/**
 * Validation message of a form field.
 *
 * @param props - UI SDK FieldError props.
 * @returns Styled error element.
 * @remarks `match` defaults to `true`, so a rendered custom (server or form) error is always shown; the UI SDK only
 * shows `FieldError` when `match` is set or the field reports a native constraint violation. See
 * {@link http://localhost:3002/docs/contributing#tailwind-and-ui-sdk | Tailwind and UI SDK conventions}.
 */
export function FieldError({
  className,
  match = true,
  ...errorProps
}: ComponentProps<typeof UiFieldError>) {
  return (
    <UiFieldError
      {...errorProps}
      match={match}
      className={mergeClassName('text-sm text-destructive', className)}
    />
  );
}

/**
 * Single-line text input built on UI SDK Input.
 *
 * @param props - UI SDK Input props (native input attributes included).
 * @returns Styled input element.
 * @remarks See {@link http://localhost:3002/docs/contributing#tailwind-and-ui-sdk | Tailwind and UI SDK conventions}.
 */
export function Input({ className, ...inputProps }: ComponentProps<typeof UiInput>) {
  return (
    <UiInput
      {...inputProps}
      className={mergeClassName(
        'w-full rounded-control border border-border bg-card px-md py-2.5 text-base text-foreground transition-colors duration-200 placeholder:text-muted-foreground focus-visible:border-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50',
        className,
      )}
    />
  );
}
