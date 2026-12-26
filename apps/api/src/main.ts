import 'reflect-metadata';
import { Logger, StandardSchemaValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ApiExceptionFilter } from './common/errors/api-exception.filter';
import { requestContextMiddleware } from './common/http/request-context.middleware';
import { setupOpenApi } from './common/openapi/openapi';
import { createValidationExceptionFactory } from './common/validation/validation-exception.factory';
import { getEnv } from './config/env';

/**
 * Bootstraps the NestJS API: request-id + access logging, global `/api` prefix, built-in Standard Schema
 * validation, uniform error filter, CORS, OpenAPI (non-production) and graceful shutdown.
 *
 * @remarks See {@link http://localhost:3002/docs/getting-started#api | Local startup guide}.
 */
async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  const apiEnv = getEnv();

  app.use(requestContextMiddleware);
  app.setGlobalPrefix('api');
  app.useGlobalPipes(
    new StandardSchemaValidationPipe({
      exceptionFactory: createValidationExceptionFactory(),
    }),
  );
  app.useGlobalFilters(new ApiExceptionFilter());
  app.enableCors({ origin: apiEnv.WEB_ORIGIN, credentials: true });
  app.enableShutdownHooks();
  setupOpenApi(app);

  await app.listen(apiEnv.PORT, '0.0.0.0');
  Logger.log(`API is listening on http://localhost:${apiEnv.PORT}/api`, 'Bootstrap');
}

void bootstrap();
