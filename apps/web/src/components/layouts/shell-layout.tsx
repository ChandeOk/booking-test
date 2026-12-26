import type { ReactNode } from 'react';
import { UserMenu } from '../../features/auth/user-menu';

/**
 * Navigation entry of a shell layout. Items without `isCurrent` are visual stubs for future stages.
 *
 * @remarks See {@link http://localhost:3002/docs/features/auth#frontend | Auth frontend}.
 */
export interface ShellNavItem {
  readonly label: string;
  readonly hint?: string;
  readonly isCurrent?: boolean;
}

/**
 * Props of {@link ShellLayout}.
 *
 * @remarks See {@link http://localhost:3002/docs/features/auth#frontend | Auth frontend}.
 */
export interface ShellLayoutProps {
  readonly title: string;
  readonly subtitle: string;
  readonly phone: string;
  readonly navItems: readonly ShellNavItem[];
  readonly children: ReactNode;
}

/**
 * Shared layout of the admin and client areas: title, signed-in user with logout, stub navigation and page content.
 *
 * @param props - Layout title, subtitle, user phone, navigation stub items and content.
 * @returns Authenticated area shell.
 * @remarks See {@link http://localhost:3002/docs/features/auth#frontend | Auth frontend}.
 */
export function ShellLayout({ title, subtitle, phone, navItems, children }: ShellLayoutProps) {
  return (
    <div className="flex flex-col gap-lg">
      <header className="flex flex-wrap items-center justify-between gap-md rounded-card border border-border bg-card p-lg shadow-sm">
        <div>
          <p className="text-xs font-semibold tracking-wide text-primary uppercase">{subtitle}</p>
          <h1 className="text-2xl font-bold text-foreground">{title}</h1>
        </div>
        <UserMenu phone={phone} />
      </header>

      <nav aria-label={`Навигация: ${title}`} className="flex flex-wrap gap-sm">
        {navItems.map((navItem) => (
          <span
            key={navItem.label}
            aria-current={navItem.isCurrent ? 'page' : undefined}
            className={
              navItem.isCurrent
                ? 'inline-flex items-center gap-xs rounded-control border border-primary bg-card px-md py-1.5 text-sm font-semibold text-primary'
                : 'inline-flex items-center gap-xs rounded-control border border-dashed border-border bg-card px-md py-1.5 text-sm text-muted-foreground'
            }
          >
            {navItem.label}
            {navItem.hint === undefined ? null : (
              <span className="rounded-full bg-muted px-xs py-0.5 text-xs text-muted-foreground">
                {navItem.hint}
              </span>
            )}
          </span>
        ))}
      </nav>

      {children}
    </div>
  );
}
