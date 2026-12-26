import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import { DomainError } from '../../../common/errors/domain-error';
import type { RequestWithContext } from '../../../common/http/request-with-context';
import type { IntegrationActor } from '../../../common/tenant/tenant-scope';

/**
 * Parameter decorator that extracts the business context resolved by `ApiKeyGuard`.
 *
 * @returns `{ businessId, apiKeyId }` of the authenticated API key.
 * @throws {DomainError} `INVALID_API_KEY` when the route is used without `ApiKeyGuard`.
 * @remarks See {@link http://localhost:3002/docs/integrations/incoming-api#auth | Incoming API authentication}.
 */
export const CurrentIntegration = createParamDecorator(
  (_data: unknown, context: ExecutionContext): IntegrationActor => {
    const request = context.switchToHttp().getRequest<RequestWithContext>();
    if (request.integrationActor === undefined) {
      throw new DomainError('INVALID_API_KEY', 'API key is required');
    }
    return request.integrationActor;
  },
);
