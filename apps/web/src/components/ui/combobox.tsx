import {
  Combobox as UiCombobox,
  ComboboxContent as UiComboboxContent,
  ComboboxEmpty as UiComboboxEmpty,
  ComboboxInput as UiComboboxInput,
  ComboboxItem as UiComboboxItem,
  ComboboxLabel as UiComboboxLabel,
  ComboboxList as UiComboboxList,
} from '@ui-sdk/react/combobox';
import type { ComponentProps } from 'react';
import { mergeClassName } from '../../lib/cn';

/**
 * Root of the combobox; owns the value and typeahead filtering from UI SDK.
 *
 * @remarks See {@link http://localhost:3002/docs/contributing#tailwind-and-ui-sdk | Tailwind and UI SDK conventions}.
 */
export const Combobox = UiCombobox;

/**
 * Visible label of the combobox input.
 *
 * @param props - UI SDK ComboboxLabel props.
 * @returns Styled label element.
 * @remarks See {@link http://localhost:3002/docs/contributing#tailwind-and-ui-sdk | Tailwind and UI SDK conventions}.
 */
export function ComboboxLabel({
  className,
  ...labelProps
}: ComponentProps<typeof UiComboboxLabel>) {
  return (
    <UiComboboxLabel
      {...labelProps}
      className={mergeClassName('mb-xs block text-sm font-medium text-foreground', className)}
    />
  );
}

/**
 * Search input that filters combobox options while typing.
 *
 * @param props - UI SDK ComboboxInput props.
 * @returns Styled input element.
 * @remarks See {@link http://localhost:3002/docs/contributing#tailwind-and-ui-sdk | Tailwind and UI SDK conventions}.
 */
export function ComboboxInput({
  className,
  ...inputProps
}: ComponentProps<typeof UiComboboxInput>) {
  return (
    <UiComboboxInput
      {...inputProps}
      className={mergeClassName(
        'w-full rounded-control border border-border bg-card px-md py-2.5 text-sm text-foreground transition-colors duration-200 placeholder:text-muted-foreground focus-visible:border-primary',
        className,
      )}
    />
  );
}

/**
 * Floating list container of the combobox.
 *
 * @param props - UI SDK ComboboxContent props.
 * @returns Styled combobox popup element.
 * @remarks See {@link http://localhost:3002/docs/contributing#tailwind-and-ui-sdk | Tailwind and UI SDK conventions}.
 */
export function ComboboxContent({
  className,
  ...contentProps
}: ComponentProps<typeof UiComboboxContent>) {
  return (
    <UiComboboxContent
      {...contentProps}
      className={mergeClassName(
        'z-50 min-w-(--anchor-width) rounded-card border border-border bg-card p-xs text-card-foreground shadow-lg',
        className,
      )}
    />
  );
}

/**
 * List of combobox options inside {@link ComboboxContent}.
 *
 * @remarks See {@link http://localhost:3002/docs/contributing#tailwind-and-ui-sdk | Tailwind and UI SDK conventions}.
 */
export const ComboboxList = UiComboboxList;

/**
 * Searchable option inside the combobox list.
 *
 * @param props - UI SDK ComboboxItem props (`value` required).
 * @returns Styled option element.
 * @remarks See {@link http://localhost:3002/docs/contributing#tailwind-and-ui-sdk | Tailwind and UI SDK conventions}.
 */
export function ComboboxItem({ className, ...itemProps }: ComponentProps<typeof UiComboboxItem>) {
  return (
    <UiComboboxItem
      {...itemProps}
      className={mergeClassName(
        'flex cursor-pointer items-center justify-between gap-sm rounded-control px-md py-1.5 text-sm outline-none data-highlighted:bg-muted data-selected:font-semibold data-disabled:cursor-not-allowed data-disabled:opacity-50',
        className,
      )}
    />
  );
}

/**
 * Message shown when no option matches the typed query.
 *
 * @param props - UI SDK ComboboxEmpty props.
 * @returns Styled empty-state text.
 * @remarks See {@link http://localhost:3002/docs/contributing#tailwind-and-ui-sdk | Tailwind and UI SDK conventions}.
 */
export function ComboboxEmpty({
  className,
  ...emptyProps
}: ComponentProps<typeof UiComboboxEmpty>) {
  return (
    <UiComboboxEmpty
      {...emptyProps}
      className={mergeClassName('px-md py-2 text-sm text-muted-foreground', className)}
    />
  );
}
