interface PostgresErrorCandidate {
  readonly code?: unknown;
  readonly constraint?: unknown;
  readonly cause?: unknown;
}

const MAX_CAUSE_DEPTH = 4;

/**
 * Checks whether an error thrown by a Drizzle query or transaction is a PostgreSQL unique violation
 * (`23505`), optionally limited to a specific constraint name.
 *
 * @param error - Error thrown by Drizzle; `DrizzleQueryError` wraps the original `pg` error in `cause`.
 * @param constraintName - Expected unique constraint or index name, for example `businesses_slug_unique`.
 * @returns `true` when the error chain contains a `23505` violation of the given constraint.
 * @remarks Used by repositories to map database uniqueness races to domain errors (`BUSINESS_SLUG_TAKEN`, `HALL_NAME_TAKEN`). See {@link http://localhost:3002/docs/features/businesses-and-halls#errors | Business and hall errors}.
 */
export function isUniqueViolation(error: unknown, constraintName?: string): boolean {
  let currentError: unknown = error;
  for (let depth = 0; depth < MAX_CAUSE_DEPTH; depth += 1) {
    if (typeof currentError !== 'object' || currentError === null) {
      return false;
    }
    const candidate = currentError as PostgresErrorCandidate;
    if (candidate.code === '23505') {
      return constraintName === undefined || candidate.constraint === constraintName;
    }
    currentError = candidate.cause;
  }
  return false;
}
