import type { BusinessMembership } from '@booking/contracts';
import { useNavigate } from '@tanstack/react-router';
import { Building2, ChevronDown } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../components/ui';

/**
 * Props of {@link BusinessSwitcher}.
 *
 * @remarks See {@link http://localhost:3002/docs/features/businesses-and-halls#frontend | Businesses and halls frontend}.
 */
export interface BusinessSwitcherProps {
  readonly memberships: readonly BusinessMembership[];
  readonly currentBusinessId?: string;
}

/**
 * Header select that switches between businesses when the user belongs to more than one.
 *
 * @param props - Memberships from the auth session and the business id of the current route, if any.
 * @returns Select control or `null` when the user has zero or one membership.
 * @remarks Navigates to the halls page of the chosen business. See {@link http://localhost:3002/docs/features/businesses-and-halls#frontend | Businesses and halls frontend}.
 */
export function BusinessSwitcher({ memberships, currentBusinessId }: BusinessSwitcherProps) {
  const navigate = useNavigate();

  if (memberships.length <= 1) {
    return null;
  }

  return (
    <div className="w-56">
      <Select
        items={memberships.map((membership) => ({
          value: membership.businessId,
          label: membership.businessName,
        }))}
        value={currentBusinessId ?? null}
        placeholder="Выберите бизнес"
        onValueChange={(nextBusinessId) => {
          if (typeof nextBusinessId !== 'string' || nextBusinessId === currentBusinessId) {
            return;
          }
          navigate({
            to: '/admin/$businessId/halls',
            params: { businessId: nextBusinessId },
          });
        }}
      >
        <SelectTrigger aria-label="Переключить бизнес">
          <span className="flex items-center gap-sm truncate">
            <Building2 aria-hidden="true" className="size-4 text-primary" />
            <SelectValue />
          </span>
          <ChevronDown aria-hidden="true" className="size-4 text-muted-foreground" />
        </SelectTrigger>
        <SelectContent>
          {memberships.map((membership) => (
            <SelectItem key={membership.businessId} value={membership.businessId}>
              {membership.businessName}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
