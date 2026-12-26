import { type ApiError, apiErrorSchema } from '@booking/contracts';
import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  Logger,
} from '@nestjs/common';
import type { Response } from 'express';
import type { RequestWithContext } from '../http/request-with-context';
import { DomainError } from './domain-error';
import { getGenericErrorCodeForHttpStatus } from './http-status-by-error-code';

/**
 * Global exception filter that converts domain errors, NestJS HTTP exceptions and unexpected errors
 * into the uniform API error envelope `{ code, message, details?, requestId }`.
 *
 * @remarks Unexpected errors are logged with the request id and returned as `500 INTERNAL_ERROR` without internals. See {@link http://localhost:3002/docs/api-reference#errors | API errors}.
 */
@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(ApiExceptionFilter.name);

  /**
   * Handles any exception thrown while processing an HTTP request.
   *
   * @param exception - Thrown domain, HTTP or unexpected error.
   * @param host - NestJS arguments host used to access the current request and response.
   * @remarks See {@link http://localhost:3002/docs/api-reference#errors | API errors}.
   */
  catch(exception: unknown, host: ArgumentsHost): void {
    const httpContext = host.switchToHttp();
    const request = httpContext.getRequest<RequestWithContext>();
    const response = httpContext.getResponse<Response>();
    const requestId = request.requestId ?? 'unknown';
    const { httpStatus, errorBody } = this.toApiError(exception, requestId);

    if (httpStatus >= 500) {
      const errorStack = exception instanceof Error ? exception.stack : undefined;
      this.logger.error(
        JSON.stringify({
          requestId,
          method: request.method,
          path: request.originalUrl,
          code: errorBody.code,
          message: errorBody.message,
        }),
        errorStack,
      );
    }

    response.status(httpStatus).json(apiErrorSchema.parse(errorBody));
  }

  private toApiError(
    exception: unknown,
    requestId: string,
  ): { httpStatus: number; errorBody: ApiError } {
    if (exception instanceof DomainError) {
      const details = exception.details === undefined ? undefined : exception.details;
      return {
        httpStatus: exception.httpStatus,
        errorBody: {
          code: exception.code,
          message: exception.message,
          ...(details === undefined ? {} : { details }),
          requestId,
        },
      };
    }

    if (exception instanceof HttpException) {
      const httpStatus = exception.getStatus();
      return {
        httpStatus,
        errorBody: {
          code: getGenericErrorCodeForHttpStatus(httpStatus),
          message: this.extractHttpExceptionMessage(exception),
          requestId,
        },
      };
    }

    return {
      httpStatus: 500,
      errorBody: {
        code: 'INTERNAL_ERROR',
        message: 'Internal server error',
        requestId,
      },
    };
  }

  private extractHttpExceptionMessage(exception: HttpException): string {
    const exceptionResponse = exception.getResponse();
    if (typeof exceptionResponse === 'string') {
      return exceptionResponse;
    }
    if (typeof exceptionResponse === 'object' && exceptionResponse !== null) {
      const message = (exceptionResponse as { message?: unknown }).message;
      if (typeof message === 'string') {
        return message;
      }
      if (Array.isArray(message)) {
        return message.map((messagePart) => String(messagePart)).join('; ');
      }
    }
    return exception.message;
  }
}
