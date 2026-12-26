import 'reflect-metadata';
import {
  Body,
  Controller,
  Get,
  type INestApplication,
  Param,
  Post,
  StandardSchemaValidationPipe,
} from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { ApiExceptionFilter } from '../errors/api-exception.filter';
import { createValidationExceptionFactory } from '../validation/validation-exception.factory';
import { requestContextMiddleware } from './request-context.middleware';

const createTestItemSchema = z.object({
  name: z.string().min(2),
  quantity: z.number().int().positive(),
});
type CreateTestItemInput = z.infer<typeof createTestItemSchema>;

@Controller('test-items')
class TestItemsController {
  @Post()
  createItem(@Body({ schema: createTestItemSchema }) itemInput: CreateTestItemInput) {
    return { received: itemInput };
  }

  @Get(':id')
  findItem(@Param('id', { schema: z.uuid() }) itemId: string) {
    return { id: itemId };
  }
}

describe('API foundation: StandardSchemaValidationPipe, error filter, request id and OpenAPI', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [TestItemsController],
    }).compile();

    app = moduleRef.createNestApplication();
    app.use(requestContextMiddleware);
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new StandardSchemaValidationPipe({
        exceptionFactory: createValidationExceptionFactory(),
      }),
    );
    app.useGlobalFilters(new ApiExceptionFilter());
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('validates a body with a Zod schema, strips unknown keys and echoes the request id', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/test-items')
      .set('X-Request-Id', 'test-request-id')
      .send({ name: 'Зал А', quantity: 2, unknownField: true })
      .expect(201);

    expect(response.body).toEqual({ received: { name: 'Зал А', quantity: 2 } });
    expect(response.headers['x-request-id']).toBe('test-request-id');
  });

  it('returns the uniform VALIDATION_FAILED envelope for invalid input', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/test-items')
      .set('X-Request-Id', 'invalid-body')
      .send({ name: 'A', quantity: -1 })
      .expect(400);

    expect(response.body.code).toBe('VALIDATION_FAILED');
    expect(response.body.message).toBe('Request validation failed');
    expect(response.body.requestId).toBe('invalid-body');
    expect(response.body.details).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ path: 'name', message: expect.any(String) }),
        expect.objectContaining({ path: 'quantity', message: expect.any(String) }),
      ]),
    );
  });

  it('validates path params with a Zod schema', async () => {
    const validResponse = await request(app.getHttpServer())
      .get('/api/test-items/00000000-0000-4000-8000-000000000001')
      .expect(200);
    expect(validResponse.body).toEqual({ id: '00000000-0000-4000-8000-000000000001' });

    const invalidResponse = await request(app.getHttpServer())
      .get('/api/test-items/not-a-uuid')
      .expect(400);
    expect(invalidResponse.body.code).toBe('VALIDATION_FAILED');
    expect(invalidResponse.body.details).toEqual([{ path: '', message: 'Invalid UUID' }]);
  });

  it('converts unknown routes into the uniform NOT_FOUND envelope', async () => {
    const response = await request(app.getHttpServer()).get('/api/unknown-route').expect(404);

    expect(response.body).toMatchObject({ code: 'NOT_FOUND', requestId: expect.any(String) });
  });

  it('publishes Zod schemas in the OpenAPI document through Standard JSON Schema', () => {
    const document = SwaggerModule.createDocument(
      app,
      new DocumentBuilder().setTitle('Test API').setVersion('1.0').build(),
    );
    const itemPathKey = Object.keys(document.paths).find((pathKey) =>
      pathKey.endsWith('/test-items'),
    );
    const itemIdPathKey = Object.keys(document.paths).find((pathKey) =>
      pathKey.endsWith('/test-items/{id}'),
    );

    expect(itemPathKey).toBeDefined();
    expect(JSON.stringify(document.paths[itemPathKey ?? '']?.post)).toContain('"name"');
    expect(JSON.stringify(document.paths[itemPathKey ?? '']?.post)).toContain('"quantity"');
    expect(JSON.stringify(document.paths[itemIdPathKey ?? '']?.get)).toContain('"id"');
  });
});
