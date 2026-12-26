import type { ArgumentsHost } from '@nestjs/common';
import { HttpException, HttpStatus, Logger } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiExceptionFilter } from './api-exception.filter';
import { DomainError } from './domain-error';

function createExceptionHost(requestId = 'request-1') {
  const responseBodyHolder: { body?: unknown } = {};
  const response = {
    statusCode: 0,
    status(httpStatus: number) {
      this.statusCode = httpStatus;
      return this;
    },
    json(body: unknown) {
      responseBodyHolder.body = body;
      return this;
    },
  };
  const host = {
    switchToHttp: () => ({
      getRequest: () => ({
        requestId,
        method: 'POST',
        originalUrl: '/api/test',
      }),
      getResponse: () => response,
    }),
  } as unknown as ArgumentsHost;
  return { host, response, responseBodyHolder };
}

function runFilter(filter: ApiExceptionFilter, exception: unknown, requestId = 'request-1') {
  const { host, response, responseBodyHolder } = createExceptionHost(requestId);
  filter.catch(exception, host);
  return { response, body: responseBodyHolder.body as Record<string, unknown> };
}

describe('ApiExceptionFilter', () => {
  beforeEach(() => {
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });

  it('converts body-parser oversized payload errors into 413 PAYLOAD_TOO_LARGE without internals', () => {
    const filter = new ApiExceptionFilter();
    const bodyParserError = Object.assign(new Error('request entity too large'), {
      status: 413,
      type: 'entity.too.large',
    });

    const { response, body } = runFilter(filter, bodyParserError, 'large-body');
    expect(response.statusCode).toBe(413);
    expect(body).toEqual({
      code: 'PAYLOAD_TOO_LARGE',
      message: 'Request body is too large',
      requestId: 'large-body',
    });
  });

  it('converts malformed JSON errors into 400 VALIDATION_FAILED', () => {
    const filter = new ApiExceptionFilter();
    const bodyParserError = Object.assign(new SyntaxError('Unexpected token'), {
      status: 400,
      type: 'entity.parse.failed',
    });

    const { response, body } = runFilter(filter, bodyParserError, 'bad-json');
    expect(response.statusCode).toBe(400);
    expect(body).toMatchObject({
      code: 'VALIDATION_FAILED',
      message: 'Malformed request body',
      requestId: 'bad-json',
    });
  });

  it('keeps domain and HTTP errors in the uniform envelope', () => {
    const filter = new ApiExceptionFilter();
    const domainResult = runFilter(filter, new DomainError('FORBIDDEN', 'Cross-origin request'));
    expect(domainResult.response.statusCode).toBe(403);
    expect(domainResult.body).toMatchObject({ code: 'FORBIDDEN', requestId: 'request-1' });

    const httpResult = runFilter(
      filter,
      new HttpException('Too many requests', HttpStatus.TOO_MANY_REQUESTS),
    );
    expect(httpResult.response.statusCode).toBe(429);
    expect(httpResult.body).toMatchObject({ code: 'TOO_MANY_REQUESTS' });

    const frameworkPayloadTooLarge = runFilter(
      filter,
      new HttpException('request entity too large', HttpStatus.PAYLOAD_TOO_LARGE),
    );
    expect(frameworkPayloadTooLarge.response.statusCode).toBe(413);
    expect(frameworkPayloadTooLarge.body).toMatchObject({
      code: 'PAYLOAD_TOO_LARGE',
      message: 'Request body is too large',
    });

    const frameworkBadRequest = runFilter(
      filter,
      new HttpException('Unexpected token in JSON', HttpStatus.BAD_REQUEST),
    );
    expect(frameworkBadRequest.response.statusCode).toBe(400);
    expect(frameworkBadRequest.body).toMatchObject({
      code: 'VALIDATION_FAILED',
      message: 'Malformed request body',
    });
  });

  it('hides unexpected error messages and stack traces behind 500 INTERNAL_ERROR', () => {
    const filter = new ApiExceptionFilter();
    const internalError = new Error('relation "secret_table" does not exist');
    const { response, body } = runFilter(filter, internalError);
    expect(response.statusCode).toBe(500);
    expect(body).toEqual({
      code: 'INTERNAL_ERROR',
      message: 'Internal server error',
      requestId: 'request-1',
    });
  });
});
