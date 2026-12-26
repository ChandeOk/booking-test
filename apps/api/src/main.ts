import 'reflect-metadata';
import { Logger, StandardSchemaValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { ApiExceptionFilter } from './common/errors/api-exception.filter';
import { requestContextMiddleware } from './common/http/request-context.middleware';
import { setupOpenApi } from './common/openapi/openapi';
import { createValidationExceptionFactory } from './common/validation/validation-exception.factory';
import { getEnv } from './config/env';

/**
 * Bootstraps the NestJS API: security headers, request-id + access logging, body size limits, global `/api`
 * prefix, built-in Standard Schema validation, uniform error filter, CORS, OpenAPI (non-production) and
 * graceful shutdown.
 *
 * @remarks See {@link http://localhost:3002/docs/getting-started#api | Local startup guide} and
 * {@link http://localhost:3002/docs/architecture/security#headers | Security headers}.
 */
async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bodyParser: false });
  const apiEnv = getEnv();

  // Trust only local/private proxies (Vite dev proxy, nginx in Docker Compose) so request.ip and rate limits use the real client.
  app.set('trust proxy', 'loopback, linklocal, uniquelocal');
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'", "'unsafe-inline'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", 'data:'],
          fontSrc: ["'self'", 'data:'],
          connectSrc: ["'self'"],
          objectSrc: ["'none'"],
          baseUri: ["'self'"],
          formAction: ["'self'"],
          frameAncestors: ["'none'"],
          upgradeInsecureRequests: null,
        },
      },
    }),
  );
  app.use(requestContextMiddleware);
  app.useBodyParser('json', { limit: apiEnv.API_BODY_LIMIT_BYTES });
  app.useBodyParser('urlencoded', { limit: apiEnv.API_BODY_LIMIT_BYTES, extended: true });
  app.setGlobalPrefix('api');
  app.useGlobalPipes(
    new StandardSchemaValidationPipe({
      exceptionFactory: createValidationExceptionFactory(),
    }),
  );
  app.useGlobalFilters(new ApiExceptionFilter());
  app.enableCors({
    origin: apiEnv.WEB_ORIGIN,
    credentials: true,
    methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'X-Request-Id', 'Idempotency-Key', 'X-Api-Key'],
    maxAge: 600,
  });
  app.enableShutdownHooks();
  setupOpenApi(app);

  await app.listen(apiEnv.PORT, '0.0.0.0');
  Logger.log(`API is listening on http://localhost:${apiEnv.PORT}/api`, 'Bootstrap');
}

void bootstrap();
