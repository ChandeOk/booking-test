import { Textarea as UiTextarea } from '@ui-sdk/react/textarea';
import type { ComponentProps } from 'react';
import { mergeClassName } from '../../lib/cn';

/**
 * Multi-line text input built on UI SDK Textarea.
 *
 * @param props - UI SDK Textarea props (native textarea attributes included).
 * @returns Styled textarea element.
 * @remarks See {@link http://localhost:3002/docs/contributing#tailwind-and-ui-sdk | Tailwind and UI SDK conventions}.
 */
export function Textarea({ className, ...textareaProps }: ComponentProps<typeof UiTextarea>) {
  return (
    <UiTextarea
      {...textareaProps}
      className={mergeClassName(
        'w-full rounded-control border border-border bg-card px-md py-2.5 text-base text-foreground transition-colors duration-200 placeholder:text-muted-foreground focus-visible:border-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50',
        className,
      )}
    />
  );
}
