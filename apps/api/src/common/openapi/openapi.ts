import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { type ApiEnv, getEnv } from '../../config/env';

/**
 * Decides whether the OpenAPI endpoints are published.
 *
 * @param apiEnv - Validated API environment.
 * @returns Explicit `OPENAPI_ENABLED` when set; otherwise `true` for any `NODE_ENV` except `production`.
 * @remarks Docker Compose runs the API with `NODE_ENV=production` and sets `OPENAPI_ENABLED=true` explicitly
 * so the local prototype exposes Swagger. See {@link http://localhost:3002/docs/api-reference#openapi | OpenAPI}.
 */
export function isOpenApiEnabled(apiEnv: Pick<ApiEnv, 'NODE_ENV' | 'OPENAPI_ENABLED'>): boolean {
  if (apiEnv.OPENAPI_ENABLED !== undefined) {
    return apiEnv.OPENAPI_ENABLED;
  }
  return apiEnv.NODE_ENV !== 'production';
}

/**
 * Publishes the OpenAPI document at `/api/openapi.json` (plus `/api/openapi.yaml` and Swagger UI at `/api/docs`)
 * when OpenAPI is enabled.
 *
 * @param app - Initialized NestJS application.
 * @remarks `@nestjs/swagger` 12 reads Standard Schema attached via `@Body({ schema })`, `@Query({ schema })`
 * and `@Param({ schema })` and converts Zod 4.2+ schemas through `~standard.jsonSchema`. Disabled by default
 * when `NODE_ENV=production`; override with `OPENAPI_ENABLED=true|false`. See {@link http://localhost:3002/docs/api-reference#openapi | OpenAPI}.
 */
export function setupOpenApi(app: INestApplication): void {
  const apiEnv = getEnv();
  if (!isOpenApiEnabled(apiEnv)) {
    return;
  }

  const swaggerConfig = new DocumentBuilder()
    .setTitle('Hall Booking API')
    .setDescription('API прототипа платформы онлайн-бронирования и управления арендой залов')
    .setVersion('1.0')
    .addApiKey({ type: 'apiKey', in: 'header', name: 'X-Api-Key' }, 'integration-api-key')
    .build();

  const documentFactory = () => SwaggerModule.createDocument(app, swaggerConfig);

  SwaggerModule.setup('api/docs', app, documentFactory, {
    jsonDocumentUrl: 'api/openapi.json',
    yamlDocumentUrl: 'api/openapi.yaml',
  });
}
