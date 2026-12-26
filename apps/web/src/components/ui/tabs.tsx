import {
  Tabs as UiTabs,
  TabsList as UiTabsList,
  TabsPanel as UiTabsPanel,
  TabsTab as UiTabsTab,
} from '@ui-sdk/react/tabs';
import type { ComponentProps } from 'react';
import { mergeClassName } from '../../lib/cn';

/**
 * Root of the tabs component; owns the selected value and arrow-key navigation.
 *
 * @remarks See {@link http://localhost:3002/docs/contributing#tailwind-and-ui-sdk | Tailwind and UI SDK conventions}.
 */
export const Tabs = UiTabs;

/**
 * Row of tab triggers with a shared accessible name (`aria-label`).
 *
 * @param props - UI SDK TabsList props.
 * @returns Styled tab list element.
 * @remarks See {@link http://localhost:3002/docs/contributing#tailwind-and-ui-sdk | Tailwind and UI SDK conventions}.
 */
export function TabsList({ className, ...listProps }: ComponentProps<typeof UiTabsList>) {
  return (
    <UiTabsList
      {...listProps}
      className={mergeClassName(
        'inline-flex items-center gap-xs rounded-control bg-muted p-xs',
        className,
      )}
    />
  );
}

/**
 * Tab trigger that selects the panel with the same `value`.
 *
 * @param props - UI SDK TabsTab props.
 * @returns Styled tab element.
 * @remarks See {@link http://localhost:3002/docs/contributing#tailwind-and-ui-sdk | Tailwind and UI SDK conventions}.
 */
export function TabsTab({ className, ...tabProps }: ComponentProps<typeof UiTabsTab>) {
  return (
    <UiTabsTab
      {...tabProps}
      className={mergeClassName(
        'min-h-11 rounded-control px-md py-1.5 text-sm font-medium text-muted-foreground transition-colors duration-200 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring data-selected:bg-card data-selected:text-foreground data-selected:shadow-sm data-disabled:cursor-not-allowed data-disabled:opacity-50 sm:min-h-0',
        className,
      )}
    />
  );
}

/**
 * Panel shown while its `value` matches the selected tab.
 *
 * @param props - UI SDK TabsPanel props.
 * @returns Styled panel element.
 * @remarks See {@link http://localhost:3002/docs/contributing#tailwind-and-ui-sdk | Tailwind and UI SDK conventions}.
 */
export function TabsPanel({ className, ...panelProps }: ComponentProps<typeof UiTabsPanel>) {
  return (
    <UiTabsPanel
      {...panelProps}
      className={mergeClassName('pt-md text-sm text-foreground', className)}
    />
  );
}
