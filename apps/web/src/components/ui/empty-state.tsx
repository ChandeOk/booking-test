import type { LucideIcon } from 'lucide-react';
import type { ComponentProps, ReactNode } from 'react';
import { cn } from '../../lib/cn';

/**
 * Props of {@link EmptyState}.
 *
 * @remarks See {@link http://localhost:3002/docs/contributing#ux-audit | UX audit}.
 */
export interface EmptyStateProps {
  readonly icon?: LucideIcon;
  readonly title: string;
  readonly description: ReactNode;
  readonly action?: ReactNode;
  readonly className?: string;
}

/**
 * Shared empty-state card with an icon, title, explanation and optional action.
 *
 * @param props - Optional lucide icon, heading, description, optional action element and extra classes.
 * @returns Dashed bordered card guiding the user to the next step.
 * @remarks Used on list pages, the calendar and the public booking page. See {@link http://localhost:3002/docs/contributing#ux-audit | UX audit}.
 */
export function EmptyState({
  icon: EmptyStateIcon,
  title,
  description,
  action,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-start gap-md rounded-card border border-dashed border-border bg-card p-lg shadow-sm',
        className,
      )}
    >
      <span className="inline-flex size-10 items-center justify-center rounded-full bg-primary/5 text-primary">
        {EmptyStateIcon === undefined ? null : (
          <EmptyStateIcon aria-hidden="true" className="size-5" />
        )}
      </span>
      <div>
        <h3 className="text-base font-semibold text-foreground">{title}</h3>
        <div className="mt-xs text-sm text-muted-foreground">{description}</div>
      </div>
      {action}
    </div>
  );
}

/**
 * Props of {@link Alert}.
 *
 * @remarks See {@link http://localhost:3002/docs/contributing#ux-audit | UX audit}.
 */
export interface AlertProps extends ComponentProps<'div'> {
  readonly variant?: 'error' | 'warning' | 'info';
}

const alertVariantClassNames = {
  error: 'border-destructive/30 bg-card text-destructive',
  warning: 'border-accent/40 bg-card text-foreground',
  info: 'border-border bg-muted text-muted-foreground',
} as const;

/**
 * Inline notification block with token colors and a contrast-safe background.
 *
 * @param props - Div props plus `variant` (`error`, `warning` or `info`).
 * @returns Alert with `role="alert"` for errors and `role="status"` otherwise.
 * @remarks Error text keeps 4.5:1 contrast on `bg-card` instead of a tinted red surface. See {@link http://localhost:3002/docs/contributing#ux-audit | UX audit}.
 */
export function Alert({ variant = 'error', className, ...alertProps }: AlertProps) {
  let role = 'status';
  if (variant === 'error') {
    role = 'alert';
  }
  return (
    <div
      role={role}
      {...alertProps}
      className={cn(
        'rounded-control border px-md py-sm text-sm',
        alertVariantClassNames[variant],
        className,
      )}
    />
  );
}
