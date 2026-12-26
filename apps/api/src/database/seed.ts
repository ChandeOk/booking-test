import { DEFAULT_CLOSING_MINUTE, DEFAULT_OPENING_MINUTE } from '@booking/contracts';
import { and, eq, isNull } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { getEnv } from '../config/env';
import * as schema from './schema';
import {
  businesses,
  businessMembers,
  hallSchedules,
  halls,
  pricingRules,
  promoCodes,
  users,
} from './schema';

/**
 * Phone number of the demo business owner created by the seed.
 *
 * @remarks Log in with this phone and OTP `0000` after stage 3. See {@link http://localhost:3002/docs/getting-started#demo-data | Demo data}.
 */
export const DEMO_OWNER_PHONE = '+79000000001';

/**
 * Public slug of the demo business (`/book/demo-studio`).
 *
 * @remarks See {@link http://localhost:3002/docs/getting-started#demo-data | Demo data}.
 */
export const DEMO_BUSINESS_SLUG = 'demo-studio';

/**
 * Promo code created by the seed: 10% off, up to 100 uses.
 *
 * @remarks See {@link http://localhost:3002/docs/getting-started#demo-data | Demo data}.
 */
export const DEMO_PROMO_CODE = 'DEMO10';

const demoHalls = [
  {
    name: 'Зал А',
    description: 'Большой зал с зеркалами и сценой',
    capacity: 40,
    sortOrder: 1,
    hourlyRateInKopecks: 150_000,
  },
  {
    name: 'Зал Б',
    description: 'Средний зал для групповых занятий',
    capacity: 25,
    sortOrder: 2,
    hourlyRateInKopecks: 120_000,
  },
  {
    name: 'Зал В',
    description: 'Уютный зал для небольших групп',
    capacity: 15,
    sortOrder: 3,
    hourlyRateInKopecks: 90_000,
  },
] as const;

const weekdays = [1, 2, 3, 4, 5, 6, 7] as const;

/**
 * Counters of rows inserted by one seed run (existing rows are kept, so a repeated run inserts 0).
 *
 * @remarks See {@link http://localhost:3002/docs/getting-started#demo-data | Demo data}.
 */
export interface SeedResult {
  users: number;
  businesses: number;
  memberships: number;
  halls: number;
  scheduleDays: number;
  pricingRules: number;
  promoCodes: number;
}

/**
 * Seeds idempotent demo data: owner user, «Demo Studio» business, three halls with daily 10:00–22:00
 * schedules, fallback pricing rules (1500/1200/900 ₽ per hour) and the `DEMO10` promo code.
 *
 * @param databaseUrl - PostgreSQL connection string; taken from the environment by default.
 * @returns Number of rows inserted per entity.
 * @throws {Error} When the database is unreachable or a seed statement fails.
 * @remarks Safe to run repeatedly: upserts use unique keys and insert nothing on the second run. See {@link http://localhost:3002/docs/getting-started#demo-data | Demo data}.
 */
export async function runSeed(databaseUrl?: string): Promise<SeedResult> {
  const connectionString = databaseUrl ?? getEnv().DATABASE_URL;
  const pool = new Pool({ connectionString });

  try {
    const database = drizzle(pool, { schema });

    return await database.transaction(async (transaction) => {
      const seedResult: SeedResult = {
        users: 0,
        businesses: 0,
        memberships: 0,
        halls: 0,
        scheduleDays: 0,
        pricingRules: 0,
        promoCodes: 0,
      };

      const insertedUsers = await transaction
        .insert(users)
        .values({ phone: DEMO_OWNER_PHONE, name: 'Демо-владелец' })
        .onConflictDoNothing({ target: users.phone })
        .returning({ id: users.id });
      seedResult.users = insertedUsers.length;
      const ownerUser =
        insertedUsers[0] ??
        (
          await transaction
            .select({ id: users.id })
            .from(users)
            .where(eq(users.phone, DEMO_OWNER_PHONE))
        )[0];
      if (ownerUser === undefined) {
        throw new Error('Seed failed to resolve the demo owner user');
      }

      const insertedBusinesses = await transaction
        .insert(businesses)
        .values({
          name: 'Demo Studio',
          slug: DEMO_BUSINESS_SLUG,
          timezone: 'Europe/Moscow',
          ownerUserId: ownerUser.id,
        })
        .onConflictDoNothing({ target: businesses.slug })
        .returning({ id: businesses.id });
      seedResult.businesses = insertedBusinesses.length;
      const business =
        insertedBusinesses[0] ??
        (
          await transaction
            .select({ id: businesses.id })
            .from(businesses)
            .where(eq(businesses.slug, DEMO_BUSINESS_SLUG))
        )[0];
      if (business === undefined) {
        throw new Error('Seed failed to resolve the demo business');
      }

      const insertedMemberships = await transaction
        .insert(businessMembers)
        .values({ businessId: business.id, userId: ownerUser.id, role: 'owner' })
        .onConflictDoNothing()
        .returning({ id: businessMembers.id });
      seedResult.memberships = insertedMemberships.length;

      for (const demoHall of demoHalls) {
        const insertedHalls = await transaction
          .insert(halls)
          .values({
            businessId: business.id,
            name: demoHall.name,
            description: demoHall.description,
            capacity: demoHall.capacity,
            sortOrder: demoHall.sortOrder,
          })
          .onConflictDoNothing({ target: [halls.businessId, halls.name] })
          .returning({ id: halls.id });
        seedResult.halls += insertedHalls.length;
        const hall =
          insertedHalls[0] ??
          (
            await transaction
              .select({ id: halls.id })
              .from(halls)
              .where(and(eq(halls.businessId, business.id), eq(halls.name, demoHall.name)))
          )[0];
        if (hall === undefined) {
          throw new Error(`Seed failed to resolve demo hall ${demoHall.name}`);
        }

        const insertedScheduleDays = await transaction
          .insert(hallSchedules)
          .values(
            weekdays.map((dayOfWeek) => ({
              hallId: hall.id,
              dayOfWeek,
              isWorking: true,
              opensAtMinute: DEFAULT_OPENING_MINUTE,
              closesAtMinute: DEFAULT_CLOSING_MINUTE,
            })),
          )
          .onConflictDoNothing({ target: [hallSchedules.hallId, hallSchedules.dayOfWeek] })
          .returning({ id: hallSchedules.id });
        seedResult.scheduleDays += insertedScheduleDays.length;

        const existingBaseRules = await transaction
          .select({ id: pricingRules.id })
          .from(pricingRules)
          .where(
            and(
              eq(pricingRules.hallId, hall.id),
              isNull(pricingRules.dayOfWeek),
              eq(pricingRules.startsAtMinute, 0),
              eq(pricingRules.endsAtMinute, 1440),
              eq(pricingRules.durationFromMinutes, 0),
            ),
          );
        if (existingBaseRules.length === 0) {
          await transaction.insert(pricingRules).values({
            businessId: business.id,
            hallId: hall.id,
            dayOfWeek: null,
            startsAtMinute: 0,
            endsAtMinute: 1440,
            durationFromMinutes: 0,
            pricePerHour: demoHall.hourlyRateInKopecks,
          });
          seedResult.pricingRules += 1;
        }
      }

      const insertedPromoCodes = await transaction
        .insert(promoCodes)
        .values({
          businessId: business.id,
          code: DEMO_PROMO_CODE,
          discountType: 'percent',
          discountValue: 10,
          maxUses: 100,
          isActive: true,
        })
        .onConflictDoNothing({ target: [promoCodes.businessId, promoCodes.code] })
        .returning({ id: promoCodes.id });
      seedResult.promoCodes = insertedPromoCodes.length;

      return seedResult;
    });
  } finally {
    await pool.end();
  }
}
