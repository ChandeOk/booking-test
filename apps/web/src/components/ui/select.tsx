import {
  Select as UiSelect,
  SelectContent as UiSelectContent,
  SelectItem as UiSelectItem,
  SelectLabel as UiSelectLabel,
  SelectTrigger as UiSelectTrigger,
  SelectValue as UiSelectValue,
} from '@ui-sdk/react/select';
import type { ComponentProps } from 'react';
import { mergeClassName } from '../../lib/cn';

/**
 * Root of the select; owns the value and keyboard/typeahead behavior from UI SDK.
 *
 * @remarks See {@link http://localhost:3002/docs/contributing#tailwind-and-ui-sdk | Tailwind and UI SDK conventions}.
 */
export const Select = UiSelect;

/**
 * Visible label of a standalone select.
 *
 * @param props - UI SDK SelectLabel props.
 * @returns Styled label element.
 * @remarks See {@link http://localhost:3002/docs/contributing#tailwind-and-ui-sdk | Tailwind and UI SDK conventions}.
 */
export function SelectLabel({ className, ...labelProps }: ComponentProps<typeof UiSelectLabel>) {
  return (
    <UiSelectLabel
      {...labelProps}
      className={mergeClassName('mb-xs block text-sm font-medium text-foreground', className)}
    />
  );
}

/**
 * Button that opens the select list.
 *
 * @param props - UI SDK SelectTrigger props.
 * @returns Styled trigger element.
 * @remarks See {@link http://localhost:3002/docs/contributing#tailwind-and-ui-sdk | Tailwind and UI SDK conventions}.
 */
export function SelectTrigger({
  className,
  ...triggerProps
}: ComponentProps<typeof UiSelectTrigger>) {
  return (
    <UiSelectTrigger
      {...triggerProps}
      className={mergeClassName(
        'inline-flex min-h-11 w-full items-center justify-between gap-sm rounded-control border border-border bg-card px-md py-2.5 text-left text-sm text-foreground transition-colors duration-200 hover:border-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring data-open:border-primary data-placeholder:text-muted-foreground data-disabled:cursor-not-allowed data-disabled:opacity-50 sm:min-h-0',
        className,
      )}
    />
  );
}

/**
 * Displays the selected option label inside the trigger.
 *
 * @remarks See {@link http://localhost:3002/docs/contributing#tailwind-and-ui-sdk | Tailwind and UI SDK conventions}.
 */
export const SelectValue = UiSelectValue;

/**
 * Floating list of select options.
 *
 * @param props - UI SDK SelectContent props.
 * @returns Styled listbox element.
 * @remarks See {@link http://localhost:3002/docs/contributing#tailwind-and-ui-sdk | Tailwind and UI SDK conventions}.
 */
export function SelectContent({
  className,
  ...contentProps
}: ComponentProps<typeof UiSelectContent>) {
  return (
    <UiSelectContent
      {...contentProps}
      className={mergeClassName(
        'z-50 max-h-72 min-w-(--anchor-width) overflow-auto rounded-card border border-border bg-card p-xs text-card-foreground shadow-lg',
        className,
      )}
    />
  );
}

/**
 * Selectable option inside the select list.
 *
 * @param props - UI SDK SelectItem props (`value` required).
 * @returns Styled option element.
 * @remarks See {@link http://localhost:3002/docs/contributing#tailwind-and-ui-sdk | Tailwind and UI SDK conventions}.
 */
export function SelectItem({ className, ...itemProps }: ComponentProps<typeof UiSelectItem>) {
  return (
    <UiSelectItem
      {...itemProps}
      className={mergeClassName(
        'flex cursor-pointer items-center justify-between gap-sm rounded-control px-md py-1.5 text-sm outline-none data-highlighted:bg-muted data-selected:font-semibold data-disabled:cursor-not-allowed data-disabled:opacity-50',
        className,
      )}
    />
  );
}
