import { createLink } from '@tanstack/react-router';
import type { ComponentProps } from 'react';
import { cn } from '../../lib/cn';

const shellNavItemBaseClassName =
  'inline-flex items-center gap-xs rounded-control border px-md py-1.5 text-sm';

const shellNavItemStubClassName = `${shellNavItemBaseClassName} border-dashed border-border bg-card text-muted-foreground`;

const shellNavLinkClassName = cn(
  shellNavItemBaseClassName,
  'border-border bg-card font-medium text-muted-foreground transition-colors duration-200 hover:border-primary hover:text-primary',
  'data-[status=active]:border-primary data-[status=active]:font-semibold data-[status=active]:text-primary',
);

/**
 * Props of {@link ShellNavStub}.
 *
 * @remarks See {@link http://localhost:3002/docs/contributing#frontend-conventions | Frontend conventions}.
 */
export interface ShellNavStubProps {
  readonly label: string;
  readonly hint?: string;
  readonly isCurrent?: boolean;
}

/**
 * Non-clickable navigation item for sections planned for future stages.
 *
 * @param props - Label, optional stage hint and current-page flag.
 * @returns Styled navigation stub.
 * @remarks See {@link http://localhost:3002/docs/contributing#frontend-conventions | Frontend conventions}.
 */
export function ShellNavStub({ label, hint, isCurrent = false }: ShellNavStubProps) {
  return (
    <span
      aria-current={isCurrent ? 'page' : undefined}
      className={
        isCurrent
          ? `${shellNavItemBaseClassName} border-primary bg-card font-semibold text-primary`
          : shellNavItemStubClassName
      }
    >
      {label}
      {hint === undefined ? null : (
        <span className="rounded-full bg-muted px-xs py-0.5 text-xs text-muted-foreground">
          {hint}
        </span>
      )}
    </span>
  );
}

function ShellNavAnchor({ className, ...anchorProps }: ComponentProps<'a'>) {
  return <a {...anchorProps} className={cn(shellNavLinkClassName, className)} />;
}

/**
 * Typed TanStack Router link styled as a shell navigation item; gets `data-status="active"` when current.
 *
 * @remarks Created with `createLink`, so `to` and `params` are checked against the generated route tree. See {@link http://localhost:3002/docs/contributing#frontend-conventions | Frontend conventions}.
 */
export const ShellNavLink = createLink(ShellNavAnchor);
