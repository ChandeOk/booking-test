import { createFileRoute } from '@tanstack/react-router';
import { PromoCodesPage } from '../../../features/promo-codes/promo-codes-page';

function PromoCodesRoutePage() {
  const { businessId } = Route.useParams();
  return <PromoCodesPage businessId={businessId} />;
}

/**
 * `/admin/$businessId/promo-codes` route: promo code list of the business with create/edit dialog,
 * copy and activate/deactivate actions.
 *
 * @remarks See {@link http://localhost:3002/docs/features/promo-codes#frontend | Promo codes frontend}.
 */
export const Route = createFileRoute('/admin/$businessId/promo-codes')({
  component: PromoCodesRoutePage,
});
