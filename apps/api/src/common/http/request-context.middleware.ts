import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import type { RequestWithContext } from './request-with-context';

const requestIdHeaderName = 'x-request-id';
const requestIdMaxLength = 128;

/**
 * Express middleware: assigns a request id, echoes it in the `X-Request-Id` response header and writes
 * one structured JSON access-log line per finished request.
 *
 * @param request - Incoming Express request.
 * @param response - Outgoing Express response.
 * @param next - Next middleware in the chain.
 * @remarks The incoming `X-Request-Id` header is reused when present (clipped to 128 characters), otherwise a UUID v4 is generated. See {@link http://localhost:3002/docs/api-reference#request-id | Request id}.
 */
export function requestContextMiddleware(
  request: Request,
  response: Response,
  next: NextFunction,
): void {
  const requestWithContext = request as RequestWithContext;
  const incomingRequestId = request.header(requestIdHeaderName)?.trim();
  const requestId =
    incomingRequestId !== undefined && incomingRequestId !== ''
      ? incomingRequestId.slice(0, requestIdMaxLength)
      : randomUUID();
  const startedAtNanoseconds = process.hrtime.bigint();

  requestWithContext.requestId = requestId;
  response.setHeader('X-Request-Id', requestId);

  response.on('finish', () => {
    const durationInMilliseconds =
      Number(process.hrtime.bigint() - startedAtNanoseconds) / 1_000_000;
    console.log(
      JSON.stringify({
        level: 'info',
        type: 'http_request',
        requestId,
        method: request.method,
        path: request.originalUrl,
        statusCode: response.statusCode,
        durationMs: Math.round(durationInMilliseconds * 100) / 100,
      }),
    );
  });

  next();
}
