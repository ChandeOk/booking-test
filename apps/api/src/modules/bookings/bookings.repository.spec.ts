import { describe, expect, it } from 'vitest';
import type { DatabaseService } from '../../database/database.service';
import { BookingsRepository } from './bookings.repository';

function createFailingDatabaseService(postgresError: unknown): DatabaseService {
  const drizzleError = new Error('Failed query', { cause: postgresError });
  const failingDatabase = {
    db: {
      transaction: async () => {
        throw drizzleError;
      },
    },
  };
  return failingDatabase as unknown as DatabaseService;
}

const bookingInput = {
  businessId: 'business-1',
  hallId: 'hall-1',
  clientUserId: null,
  clientName: 'Иван',
  clientPhone: '+79001112233',
  createdByUserId: 'user-1',
  startsAt: new Date('2026-12-30T07:00:00.000Z'),
  endsAt: new Date('2026-12-30T08:00:00.000Z'),
  status: 'confirmed' as const,
  source: 'admin' as const,
  baseAmount: 150_000,
  discountAmount: 0,
  totalAmount: 150_000,
  promoCodeId: null,
};

const eventInput = {
  type: 'created' as const,
  actorType: 'admin' as const,
  actorUserId: 'user-1',
  payload: {},
};

describe('BookingsRepository exclusion constraint mapping', () => {
  it('maps bookings_hall_no_overlap violation to BOOKING_SLOT_TAKEN on create', async () => {
    const repository = new BookingsRepository(
      createFailingDatabaseService(
        Object.assign(new Error('conflicting key value violates exclusion constraint'), {
          code: '23P01',
          constraint: 'bookings_hall_no_overlap',
        }),
      ),
    );

    await expect(repository.createWithEvent(bookingInput, eventInput)).rejects.toMatchObject({
      code: 'BOOKING_SLOT_TAKEN',
      httpStatus: 409,
      details: {
        hallId: 'hall-1',
        startsAt: '2026-12-30T07:00:00.000Z',
        endsAt: '2026-12-30T08:00:00.000Z',
      },
    });
  });

  it('maps bookings_hall_no_overlap violation to BOOKING_SLOT_TAKEN on reschedule', async () => {
    const repository = new BookingsRepository(
      createFailingDatabaseService({
        code: '23P01',
        constraint: 'bookings_hall_no_overlap',
      }),
    );

    await expect(
      repository.rescheduleWithEvent(
        'business-1',
        'booking-1',
        {
          startsAt: new Date('2026-12-30T07:30:00.000Z'),
          endsAt: new Date('2026-12-30T08:30:00.000Z'),
          baseAmount: 150_000,
          discountAmount: 0,
          totalAmount: 150_000,
        },
        { ...eventInput, type: 'updated' },
      ),
    ).rejects.toMatchObject({ code: 'BOOKING_SLOT_TAKEN', httpStatus: 409 });
  });

  it('rethrows other database errors unchanged', async () => {
    const repository = new BookingsRepository(
      createFailingDatabaseService({ code: '23P01', constraint: 'some_other_constraint' }),
    );

    await expect(repository.createWithEvent(bookingInput, eventInput)).rejects.toThrow(
      'Failed query',
    );
  });

  it('does not reschedule a booking that was cancelled concurrently before the lock', async () => {
    let updateCalled = false;
    const databaseService = {
      db: {
        transaction: async (transactionCallback: (transaction: unknown) => Promise<unknown>) => {
          const transaction = {
            select: () => ({
              from: () => ({
                where: () => ({
                  limit: () => ({
                    for: async () => [{ id: 'booking-1', status: 'cancelled' }],
                  }),
                }),
              }),
            }),
            update: () => {
              updateCalled = true;
              throw new Error('update must not run for a cancelled booking');
            },
          };
          return transactionCallback(transaction);
        },
      },
    } as unknown as DatabaseService;
    const repository = new BookingsRepository(databaseService);

    await expect(
      repository.rescheduleWithEvent(
        'business-1',
        'booking-1',
        {
          startsAt: new Date('2026-12-30T07:30:00.000Z'),
          endsAt: new Date('2026-12-30T08:30:00.000Z'),
          baseAmount: 150_000,
          discountAmount: 0,
          totalAmount: 150_000,
        },
        { ...eventInput, type: 'updated' },
      ),
    ).resolves.toBeUndefined();
    expect(updateCalled).toBe(false);
  });
});
