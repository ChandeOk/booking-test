import {
  Toast,
  ToastClose,
  ToastDescription,
  ToastTitle,
  toast,
  ToastRegion as UiToastRegion,
} from '@ui-sdk/react/toast';
import { XIcon } from 'lucide-react';

/**
 * Region that renders queued toasts once, near the app root.
 *
 * @returns Styled toast region wired to the UI SDK toast queue.
 * @remarks Call `toast('Текст', { description: '…' })` from anywhere. See {@link http://localhost:3002/docs/contributing#tailwind-and-ui-sdk | Tailwind and UI SDK conventions}.
 */
export function ToastRegion() {
  return (
    <UiToastRegion side="bottom" align="end">
      {() => (
        <Toast className="flex w-full max-w-sm items-start gap-md rounded-card border border-border bg-card p-md text-card-foreground shadow-lg">
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <ToastTitle className="text-sm font-semibold text-foreground" />
            <ToastDescription className="text-sm text-muted-foreground" />
          </div>
          <ToastClose
            aria-label="Закрыть уведомление"
            className="rounded-control p-1 text-muted-foreground transition-colors duration-200 hover:bg-muted hover:text-foreground"
          >
            <XIcon aria-hidden="true" className="size-4" />
          </ToastClose>
        </Toast>
      )}
    </UiToastRegion>
  );
}

/**
 * Shows a toast notification in the nearest {@link ToastRegion}.
 *
 * @remarks Re-exported from `@ui-sdk/react/toast`. See {@link http://localhost:3002/docs/contributing#tailwind-and-ui-sdk | Tailwind and UI SDK conventions}.
 */
export { toast };
