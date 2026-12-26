import type { ValidationIssue } from '@booking/contracts';
import type { StandardSchemaV1 } from '@standard-schema/spec';
import { DomainError } from '../errors/domain-error';

/**
 * Converts a Standard Schema issue into a flat `{ path, message }` entry.
 *
 * @param issue - Issue produced by `~standard.validate()` of a Zod (or other Standard Schema) schema.
 * @returns Validation issue with a dotted path to the invalid field.
 * @remarks See {@link http://localhost:3002/docs/api-reference#validation | Validation}.
 */
export function mapValidationIssue(issue: StandardSchemaV1.Issue): ValidationIssue {
  const pathSegments =
    issue.path?.map((pathSegment) =>
      typeof pathSegment === 'object' ? String(pathSegment.key) : String(pathSegment),
    ) ?? [];

  return {
    path: pathSegments.join('.'),
    message: issue.message,
  };
}

/**
 * Creates the `exceptionFactory` for NestJS `StandardSchemaValidationPipe`.
 *
 * @returns Factory that converts Standard Schema issues into a `VALIDATION_FAILED` {@link DomainError}.
 * @remarks Every invalid request gets `400` with `{ code: 'VALIDATION_FAILED', details: issues, requestId }`. See {@link http://localhost:3002/docs/api-reference#validation | Validation}.
 */
export function createValidationExceptionFactory(): (
  issues: readonly StandardSchemaV1.Issue[],
) => DomainError {
  return (issues) =>
    new DomainError(
      'VALIDATION_FAILED',
      'Request validation failed',
      issues.map(mapValidationIssue),
    );
}
