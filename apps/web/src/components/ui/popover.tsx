import {
  Popover as UiPopover,
  PopoverClose as UiPopoverClose,
  PopoverContent as UiPopoverContent,
  PopoverDescription as UiPopoverDescription,
  PopoverTitle as UiPopoverTitle,
  PopoverTrigger as UiPopoverTrigger,
} from '@ui-sdk/react/popover';
import type { ComponentProps } from 'react';
import { mergeClassName } from '../../lib/cn';
import { buttonClassName } from './button';

/**
 * Root of the popover; positions content against the trigger in the top layer.
 *
 * @remarks See {@link http://localhost:3002/docs/contributing#tailwind-and-ui-sdk | Tailwind and UI SDK conventions}.
 */
export const Popover = UiPopover;

/**
 * Button that toggles the popover.
 *
 * @param props - UI SDK PopoverTrigger props.
 * @returns Styled secondary button.
 * @remarks See {@link http://localhost:3002/docs/contributing#tailwind-and-ui-sdk | Tailwind and UI SDK conventions}.
 */
export function PopoverTrigger({
  className,
  ...triggerProps
}: ComponentProps<typeof UiPopoverTrigger>) {
  return (
    <UiPopoverTrigger
      {...triggerProps}
      className={mergeClassName(buttonClassName({ variant: 'secondary' }), className)}
    />
  );
}

/**
 * Floating popover surface.
 *
 * @param props - UI SDK PopoverContent props (placement props such as `side` and `align`).
 * @returns Styled popover content element.
 * @remarks See {@link http://localhost:3002/docs/contributing#tailwind-and-ui-sdk | Tailwind and UI SDK conventions}.
 */
export function PopoverContent({
  className,
  ...contentProps
}: ComponentProps<typeof UiPopoverContent>) {
  return (
    <UiPopoverContent
      {...contentProps}
      className={mergeClassName(
        'z-50 w-72 origin-(--transform-origin) rounded-card border border-border bg-card p-md text-card-foreground shadow-lg transition-[opacity,scale] duration-150 data-starting-style:scale-95 data-starting-style:opacity-0 data-ending-style:scale-95 data-ending-style:opacity-0 motion-reduce:transition-none',
        className,
      )}
    />
  );
}

/**
 * Accessible title that names the popover.
 *
 * @param props - UI SDK PopoverTitle props.
 * @returns Styled heading element.
 * @remarks See {@link http://localhost:3002/docs/contributing#tailwind-and-ui-sdk | Tailwind and UI SDK conventions}.
 */
export function PopoverTitle({ className, ...titleProps }: ComponentProps<typeof UiPopoverTitle>) {
  return (
    <UiPopoverTitle
      {...titleProps}
      className={mergeClassName('text-sm font-semibold text-foreground', className)}
    />
  );
}

/**
 * Supporting description rendered under the popover title.
 *
 * @param props - UI SDK PopoverDescription props.
 * @returns Styled description element.
 * @remarks See {@link http://localhost:3002/docs/contributing#tailwind-and-ui-sdk | Tailwind and UI SDK conventions}.
 */
export function PopoverDescription({
  className,
  ...descriptionProps
}: ComponentProps<typeof UiPopoverDescription>) {
  return (
    <UiPopoverDescription
      {...descriptionProps}
      className={mergeClassName('mt-1 text-sm text-muted-foreground', className)}
    />
  );
}

/**
 * Button that closes the popover.
 *
 * @param props - UI SDK PopoverClose props.
 * @returns Styled small secondary button.
 * @remarks See {@link http://localhost:3002/docs/contributing#tailwind-and-ui-sdk | Tailwind and UI SDK conventions}.
 */
export function PopoverClose({ className, ...closeProps }: ComponentProps<typeof UiPopoverClose>) {
  return (
    <UiPopoverClose
      {...closeProps}
      className={mergeClassName(buttonClassName({ variant: 'secondary', size: 'sm' }), className)}
    />
  );
}
