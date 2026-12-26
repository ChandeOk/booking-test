import type { ComponentProps } from 'react';
import { cn } from '../../lib/cn';

/**
 * Placeholder block shown while content is loading; respects `prefers-reduced-motion`.
 *
 * @param props - Native div attributes plus optional classes.
 * @returns Pulsing muted block with `aria-hidden="true"`.
 * @remarks Wrap loading skeletons in a container with `role="status"` and a screen-reader label. See {@link http://localhost:3002/docs/contributing#tailwind-and-ui-sdk | Tailwind and UI SDK conventions}.
 */
export function Skeleton({ className, ...skeletonProps }: ComponentProps<'div'>) {
  return (
    <div
      aria-hidden="true"
      {...skeletonProps}
      className={cn('animate-pulse rounded-control bg-muted', className)}
    />
  );
}
