import type { ReactNode } from 'react';
import { UserMenu } from '../../features/auth/user-menu';

/**
 * Props of {@link ShellLayout}.
 *
 * @remarks See {@link http://localhost:3002/docs/features/auth#frontend | Auth frontend}.
 */
export interface ShellLayoutProps {
  readonly title: string;
  readonly subtitle: string;
  readonly phone: string;
  readonly headerActions?: ReactNode;
  readonly navItems?: readonly ReactNode[];
  readonly children: ReactNode;
}

/**
 * Shared layout of the admin and client areas: title, signed-in user with logout, optional header actions,
 * navigation items and page content.
 *
 * @param props - Layout title, subtitle, user phone, optional header actions (for example business switcher), navigation items and content.
 * @returns Authenticated area shell.
 * @remarks See {@link http://localhost:3002/docs/features/auth#frontend | Auth frontend}.
 */
export function ShellLayout({
  title,
  subtitle,
  phone,
  headerActions,
  navItems,
  children,
}: ShellLayoutProps) {
  return (
    <div className="flex flex-col gap-lg">
      <header className="flex flex-wrap items-center justify-between gap-md rounded-card border border-border bg-card p-lg shadow-sm">
        <div>
          <p className="text-xs font-semibold tracking-wide text-primary uppercase">{subtitle}</p>
          <h1 className="text-2xl font-bold text-foreground">{title}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-md">
          {headerActions}
          <UserMenu phone={phone} />
        </div>
      </header>

      {navItems === undefined || navItems.length === 0 ? null : (
        <nav aria-label={`Навигация: ${title}`} className="flex flex-wrap gap-sm">
          {navItems}
        </nav>
      )}

      {children}
    </div>
  );
}
