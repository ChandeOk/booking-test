import { useNavigate } from '@tanstack/react-router';
import { LogOut } from 'lucide-react';
import { Button } from '../../components/ui';
import { useLogout } from './session';

/**
 * Props of {@link UserMenu}.
 *
 * @remarks See {@link http://localhost:3002/docs/features/auth#frontend | Auth frontend}.
 */
export interface UserMenuProps {
  phone: string;
}

/**
 * Shows the signed-in user's phone and the logout button; on logout clears the session cache and goes to `/login`.
 *
 * @param props - Phone of the current user.
 * @returns Header controls for authenticated layouts.
 * @remarks See {@link http://localhost:3002/docs/features/auth#frontend | Auth frontend}.
 */
export function UserMenu({ phone }: UserMenuProps) {
  const logoutMutation = useLogout();
  const navigate = useNavigate();

  return (
    <div className="flex items-center gap-sm">
      <span className="hidden text-sm text-muted-foreground sm:inline">{phone}</span>
      <Button
        variant="ghost"
        size="sm"
        disabled={logoutMutation.isPending}
        onClick={() => {
          logoutMutation.mutate(undefined, {
            onSettled: () => {
              navigate({ href: '/login', replace: true });
            },
          });
        }}
      >
        <LogOut aria-hidden="true" className="size-4" />
        Выйти
      </Button>
    </div>
  );
}
