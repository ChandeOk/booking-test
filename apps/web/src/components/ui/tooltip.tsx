import {
  Tooltip as UiTooltip,
  TooltipContent as UiTooltipContent,
  TooltipTrigger as UiTooltipTrigger,
} from '@ui-sdk/react/tooltip';
import type { ComponentProps } from 'react';
import { mergeClassName } from '../../lib/cn';

/**
 * Root of the tooltip.
 *
 * @remarks See {@link http://localhost:3002/docs/contributing#tailwind-and-ui-sdk | Tailwind and UI SDK conventions}.
 */
export const Tooltip = UiTooltip;

/**
 * Element that shows the tooltip on hover and focus.
 *
 * @remarks See {@link http://localhost:3002/docs/contributing#tailwind-and-ui-sdk | Tailwind and UI SDK conventions}.
 */
export const TooltipTrigger = UiTooltipTrigger;

/**
 * Short plain-text hint displayed near the trigger.
 *
 * @param props - UI SDK TooltipContent props.
 * @returns Styled tooltip bubble.
 * @remarks See {@link http://localhost:3002/docs/contributing#tailwind-and-ui-sdk | Tailwind and UI SDK conventions}.
 */
export function TooltipContent({
  className,
  ...contentProps
}: ComponentProps<typeof UiTooltipContent>) {
  return (
    <UiTooltipContent
      {...contentProps}
      className={mergeClassName(
        'z-50 rounded-control bg-foreground px-sm py-1 text-xs font-medium text-background shadow-md',
        className,
      )}
    />
  );
}
