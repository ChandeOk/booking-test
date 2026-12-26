import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { getMockEnv } from './config/env';

/**
 * Bootstraps the mock external system on port 3003 by default; `rawBody: true` keeps the exact request body for
 * `X-Webhook-Signature` verification.
 *
 * @remarks See {@link http://localhost:3002/docs/integrations/mock-external | Mock external system}.
 */
async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, { rawBody: true });
  const mockEnv = getMockEnv();

  app.enableShutdownHooks();

  await app.listen(mockEnv.PORT, '0.0.0.0');
  Logger.log(`Mock external system is listening on http://localhost:${mockEnv.PORT}`, 'Bootstrap');
}

void bootstrap();
