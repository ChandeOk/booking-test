import { Button as UiButton } from '@ui-sdk/react/button';
import type { ComponentProps } from 'react';
import { cn, mergeClassName } from '../../lib/cn';

/**
 * Visual variants of the shared button.
 *
 * @remarks See {@link http://localhost:3002/docs/contributing#tailwind-and-ui-sdk | Tailwind and UI SDK conventions}.
 */
export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'destructive';

/**
 * Sizes of the shared button.
 *
 * @remarks See {@link http://localhost:3002/docs/contributing#tailwind-and-ui-sdk | Tailwind and UI SDK conventions}.
 */
export type ButtonSize = 'sm' | 'md';

const baseButtonClassName =
  'inline-flex min-h-11 items-center justify-center gap-sm rounded-control font-semibold transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-0';

const variantButtonClassNames: Record<ButtonVariant, string> = {
  primary: 'bg-primary text-on-primary hover:bg-primary/95',
  secondary: 'border border-primary bg-transparent text-primary hover:bg-primary/5',
  ghost: 'bg-transparent text-foreground hover:bg-muted',
  destructive: 'bg-destructive text-on-destructive hover:bg-destructive/95',
};

const sizeButtonClassNames: Record<ButtonSize, string> = {
  sm: 'px-md py-1.5 text-sm',
  md: 'px-lg py-2.5 text-sm',
};

/**
 * Options accepted by {@link buttonClassName}.
 *
 * @remarks See {@link http://localhost:3002/docs/contributing#tailwind-and-ui-sdk | Tailwind and UI SDK conventions}.
 */
export interface ButtonClassNameOptions {
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
}

/**
 * Returns Tailwind classes for a button-styled element such as a TanStack Router `Link`.
 *
 * @param options - Variant, size and extra classes.
 * @returns Complete class string for a button-like element.
 * @remarks See {@link http://localhost:3002/docs/contributing#tailwind-and-ui-sdk | Tailwind and UI SDK conventions}.
 */
export function buttonClassName({
  variant = 'primary',
  size = 'md',
  className,
}: ButtonClassNameOptions = {}): string {
  return cn(
    baseButtonClassName,
    variantButtonClassNames[variant],
    sizeButtonClassNames[size],
    className,
  );
}

/**
 * Shared button built on UI SDK Button behaviors (pending state, focus, keyboard).
 *
 * @param props - UI SDK Button props plus `variant` and `size`.
 * @returns Styled button element.
 * @remarks See {@link http://localhost:3002/docs/contributing#tailwind-and-ui-sdk | Tailwind and UI SDK conventions}.
 */
export function Button({
  variant = 'primary',
  size = 'md',
  className,
  ...buttonProps
}: ComponentProps<typeof UiButton> & { variant?: ButtonVariant; size?: ButtonSize }) {
  const baseClassName = cn(
    baseButtonClassName,
    variantButtonClassNames[variant],
    sizeButtonClassNames[size],
  );

  return <UiButton {...buttonProps} className={mergeClassName(baseClassName, className)} />;
}
