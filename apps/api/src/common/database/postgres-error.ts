interface PostgresErrorCandidate {
  readonly code?: unknown;
  readonly constraint?: unknown;
  readonly cause?: unknown;
}

const MAX_CAUSE_DEPTH = 4;

function findPostgresErrorByCode(
  error: unknown,
  postgresErrorCode: string,
): PostgresErrorCandidate | undefined {
  let currentError: unknown = error;
  for (let depth = 0; depth < MAX_CAUSE_DEPTH; depth += 1) {
    if (typeof currentError !== 'object' || currentError === null) {
      return undefined;
    }
    const candidate = currentError as PostgresErrorCandidate;
    if (candidate.code === postgresErrorCode) {
      return candidate;
    }
    currentError = candidate.cause;
  }
  return undefined;
}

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
  const postgresError = findPostgresErrorByCode(error, '23505');
  if (postgresError === undefined) {
    return false;
  }
  return constraintName === undefined || postgresError.constraint === constraintName;
}

/**
 * Checks whether an error thrown by a Drizzle query or transaction is a PostgreSQL exclusion violation
 * (`23P01`), optionally limited to a specific constraint name (for example `bookings_hall_no_overlap`).
 *
 * @param error - Error thrown by Drizzle; the original `pg` error may be wrapped in `cause`.
 * @param constraintName - Expected exclusion constraint name.
 * @returns `true` when the error chain contains a `23P01` exclusion violation of the given constraint.
 * @remarks Used to map concurrent booking overlaps protected by the exclusion constraint to `409 BOOKING_SLOT_TAKEN`. See {@link http://localhost:3002/docs/features/booking-rules#errors | Booking errors}.
 */
export function isExclusionViolation(error: unknown, constraintName?: string): boolean {
  const postgresError = findPostgresErrorByCode(error, '23P01');
  if (postgresError === undefined) {
    return false;
  }
  return constraintName === undefined || postgresError.constraint === constraintName;
}
