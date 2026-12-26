import { createFileRoute, redirect } from '@tanstack/react-router';

/**
 * `/admin/$businessId` index route: opens the halls page of the business.
 *
 * @remarks See {@link http://localhost:3002/docs/features/businesses-and-halls#frontend | Businesses and halls frontend}.
 */
export const Route = createFileRoute('/admin/$businessId/')({
  beforeLoad: ({ params }) => {
    throw redirect({
      to: '/admin/$businessId/halls',
      params: { businessId: params.businessId },
    });
  },
});
