import { Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { DatabaseService } from '../../database/database.service';
import { type UserRow, users } from '../../database/schema';

/**
 * Repository of platform users (`users` table, global, not tenant-scoped).
 *
 * @remarks See {@link http://localhost:3002/docs/architecture/domain-model | Domain model}.
 */
@Injectable()
export class UsersRepository {
  constructor(private readonly databaseService: DatabaseService) {}

  /**
   * Finds a user by id.
   *
   * @param userId - User id.
   * @returns User row or `undefined` when the user does not exist.
   * @remarks See {@link http://localhost:3002/docs/features/auth#session | Session cookie}.
   */
  async findById(userId: string): Promise<UserRow | undefined> {
    const userRows = await this.databaseService.db
      .select()
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    return userRows[0];
  }

  /**
   * Finds a user by canonical phone.
   *
   * @param phone - Phone in the `+7XXXXXXXXXX` format.
   * @returns User row or `undefined` when the phone is unknown.
   * @remarks See {@link http://localhost:3002/docs/features/auth#session | Session cookie}.
   */
  async findByPhone(phone: string): Promise<UserRow | undefined> {
    const userRows = await this.databaseService.db
      .select()
      .from(users)
      .where(eq(users.phone, phone))
      .limit(1);

    return userRows[0];
  }

  /**
   * Returns the user for the phone, creating it on first successful sign-in.
   *
   * @param phone - Phone in the `+7XXXXXXXXXX` format.
   * @returns Existing or newly created user row.
   * @throws {Error} When the user cannot be created or resolved.
   * @remarks Uses `INSERT ... ON CONFLICT DO NOTHING` plus a follow-up select, so concurrent first logins are safe. See {@link http://localhost:3002/docs/features/auth | Authentication}.
   */
  async findOrCreateByPhone(phone: string): Promise<UserRow> {
    const insertedRows = await this.databaseService.db
      .insert(users)
      .values({ phone })
      .onConflictDoNothing({ target: users.phone })
      .returning();

    const insertedUser = insertedRows[0];
    if (insertedUser !== undefined) {
      return insertedUser;
    }

    const existingUser = await this.findByPhone(phone);
    if (existingUser === undefined) {
      throw new Error('Failed to resolve user by phone');
    }
    return existingUser;
  }
}
