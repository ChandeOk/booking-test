import {
  Checkbox as UiCheckbox,
  CheckboxIndicator as UiCheckboxIndicator,
} from '@ui-sdk/react/checkbox';
import { CheckIcon } from 'lucide-react';
import type { ComponentProps } from 'react';
import { mergeClassName } from '../../lib/cn';

/**
 * Accessible checkbox built on UI SDK Checkbox.
 *
 * @param props - UI SDK Checkbox props.
 * @returns Unstyled root checkbox whose indicator is rendered by {@link CheckboxIndicator}.
 * @remarks Wrap the checkbox and its label in a `<label>` or a `Field`. See {@link http://localhost:3002/docs/contributing#tailwind-and-ui-sdk | Tailwind and UI SDK conventions}.
 */
export function Checkbox({ className, ...checkboxProps }: ComponentProps<typeof UiCheckbox>) {
  return (
    <UiCheckbox
      {...checkboxProps}
      className={mergeClassName(
        'inline-flex size-5 shrink-0 items-center justify-center rounded border border-border bg-card text-on-primary transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring data-checked:border-primary data-checked:bg-primary data-disabled:cursor-not-allowed data-disabled:opacity-50',
        className,
      )}
    />
  );
}

/**
 * Check mark shown inside a checked {@link Checkbox}.
 *
 * @param props - UI SDK CheckboxIndicator props.
 * @returns Styled indicator icon.
 * @remarks See {@link http://localhost:3002/docs/contributing#tailwind-and-ui-sdk | Tailwind and UI SDK conventions}.
 */
export function CheckboxIndicator({
  className,
  children,
  ...indicatorProps
}: ComponentProps<typeof UiCheckboxIndicator>) {
  return (
    <UiCheckboxIndicator
      {...indicatorProps}
      className={mergeClassName('inline-flex items-center justify-center', className)}
    >
      {children ?? <CheckIcon aria-hidden="true" className="size-3.5" />}
    </UiCheckboxIndicator>
  );
}
