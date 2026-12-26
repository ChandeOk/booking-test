import { Injectable } from '@nestjs/common';
import { and, desc, eq, isNull, sql } from 'drizzle-orm';
import { DatabaseService } from '../../database/database.service';
import { type OtpChallengeRow, otpChallenges } from '../../database/schema';

/**
 * Repository of OTP challenges (`otp_challenges` table).
 *
 * @remarks Consuming and attempt increments are atomic SQL updates, so concurrent verifies cannot both
 * accept the same code. See {@link http://localhost:3002/docs/features/auth#limits | OTP limits}.
 */
@Injectable()
export class OtpRepository {
  constructor(private readonly databaseService: DatabaseService) {}

  /**
   * Returns the most recent OTP challenge created for the phone.
   *
   * @param phone - Phone in the canonical `+7XXXXXXXXXX` format.
   * @returns Latest challenge row or `undefined` when the phone has no challenges yet.
   * @remarks Only the latest challenge is checked on verify, so a new code replaces the previous one. See {@link http://localhost:3002/docs/features/auth#limits | OTP limits}.
   */
  async findLatestChallengeByPhone(phone: string): Promise<OtpChallengeRow | undefined> {
    const challengeRows = await this.databaseService.db
      .select()
      .from(otpChallenges)
      .where(eq(otpChallenges.phone, phone))
      .orderBy(desc(otpChallenges.createdAt), desc(otpChallenges.id))
      .limit(1);

    return challengeRows[0];
  }

  /**
   * Inserts a new OTP challenge.
   *
   * @param challengeInput - Phone, salted code hash and expiry instant.
   * @returns Inserted challenge row.
   * @throws {Error} When the insert returned no row.
   * @remarks See {@link http://localhost:3002/docs/features/auth#limits | OTP limits}.
   */
  async createChallenge(challengeInput: {
    phone: string;
    codeHash: string;
    expiresAt: Date;
  }): Promise<OtpChallengeRow> {
    const insertedRows = await this.databaseService.db
      .insert(otpChallenges)
      .values(challengeInput)
      .returning();

    const insertedChallenge = insertedRows[0];
    if (insertedChallenge === undefined) {
      throw new Error('Failed to create OTP challenge');
    }
    return insertedChallenge;
  }

  /**
   * Atomically increments the failed attempts counter of a challenge.
   *
   * @param challengeId - Challenge id.
   * @remarks See {@link http://localhost:3002/docs/features/auth#limits | OTP limits}.
   */
  async incrementAttempts(challengeId: string): Promise<void> {
    await this.databaseService.db
      .update(otpChallenges)
      .set({ attempts: sql`${otpChallenges.attempts} + 1` })
      .where(eq(otpChallenges.id, challengeId));
  }

  /**
   * Atomically marks a challenge as consumed.
   *
   * @param challengeId - Challenge id.
   * @param consumedAt - Consumption instant.
   * @returns `true` when this call consumed the challenge; `false` when it was already consumed.
   * @remarks Guarantees one-time use under concurrent verify requests. See {@link http://localhost:3002/docs/features/auth#limits | OTP limits}.
   */
  async consumeChallenge(challengeId: string, consumedAt: Date): Promise<boolean> {
    const consumedRows = await this.databaseService.db
      .update(otpChallenges)
      .set({ consumedAt })
      .where(and(eq(otpChallenges.id, challengeId), isNull(otpChallenges.consumedAt)))
      .returning({ id: otpChallenges.id });

    return consumedRows.length > 0;
  }
}
