import { createFileRoute } from '@tanstack/react-router';
import { IntegrationsPage } from '../../../features/integrations/integrations-page';

function IntegrationsRoutePage() {
  const { businessId } = Route.useParams();
  return <IntegrationsPage businessId={businessId} />;
}

/**
 * `/admin/$businessId/integrations` route: webhook endpoints, delivery log and API keys of the business.
 *
 * @remarks See {@link http://localhost:3002/docs/integrations/outgoing-webhooks#frontend | Integrations frontend}.
 */
export const Route = createFileRoute('/admin/$businessId/integrations')({
  component: IntegrationsRoutePage,
});
