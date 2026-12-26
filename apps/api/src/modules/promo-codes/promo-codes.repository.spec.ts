import { describe, expect, it } from 'vitest';
import type { DatabaseService } from '../../database/database.service';
import { PromoCodesRepository } from './promo-codes.repository';

function createUniqueViolationError() {
  return {
    code: '23505',
    constraint: 'promo_codes_business_code_unique',
  };
}

describe('PromoCodesRepository unique code mapping', () => {
  it('maps a concurrent duplicate code insert to PROMO_CODE_TAKEN', async () => {
    const databaseService = {
      db: {
        insert: () => ({
          values: () => ({
            returning: async () => {
              throw createUniqueViolationError();
            },
          }),
        }),
      },
    } as unknown as DatabaseService;
    const repository = new PromoCodesRepository(databaseService);

    await expect(
      repository.create({
        businessId: 'business-1',
        code: 'DEMO10',
        discountType: 'percent',
        discountValue: 10,
        validFrom: null,
        validTo: null,
        maxUses: null,
        minBookingAmount: null,
        isActive: true,
      }),
    ).rejects.toMatchObject({ code: 'PROMO_CODE_TAKEN', httpStatus: 409 });
  });

  it('maps a concurrent duplicate code update to PROMO_CODE_TAKEN', async () => {
    const databaseService = {
      db: {
        update: () => ({
          set: () => ({
            where: () => ({
              returning: async () => {
                throw createUniqueViolationError();
              },
            }),
          }),
        }),
      },
    } as unknown as DatabaseService;
    const repository = new PromoCodesRepository(databaseService);

    await expect(
      repository.updateById('business-1', 'promo-1', {
        code: 'DEMO10',
        discountType: 'percent',
        discountValue: 10,
        validFrom: null,
        validTo: null,
        maxUses: null,
        minBookingAmount: null,
        isActive: true,
      }),
    ).rejects.toMatchObject({ code: 'PROMO_CODE_TAKEN', httpStatus: 409 });
  });
});
