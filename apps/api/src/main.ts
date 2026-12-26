import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { getEnv } from './config/env';

/**
 * Bootstraps the NestJS API: global `/api` prefix, CORS for the web origin and graceful shutdown.
 *
 * @remarks See {@link http://localhost:3002/docs/getting-started#api | Local startup guide}.
 */
async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  const apiEnv = getEnv();

  app.setGlobalPrefix('api');
  app.enableCors({ origin: apiEnv.WEB_ORIGIN, credentials: true });
  app.enableShutdownHooks();

  await app.listen(apiEnv.PORT, '0.0.0.0');
  Logger.log(`API is listening on http://localhost:${apiEnv.PORT}/api`, 'Bootstrap');
}

void bootstrap();
