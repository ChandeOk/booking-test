import type { DiscountType } from '@booking/contracts';
import { Injectable } from '@nestjs/common';
import { and, asc, desc, eq } from 'drizzle-orm';
import { isUniqueViolation } from '../../common/database/postgres-error';
import { DomainError } from '../../common/errors/domain-error';
import { DatabaseService } from '../../database/database.service';
import { type PromoCodeRow, promoCodes } from '../../database/schema';

const PROMO_CODE_UNIQUE_CONSTRAINT = 'promo_codes_business_code_unique';

function mapPromoCodeUniqueViolation(error: unknown): never {
  if (isUniqueViolation(error, PROMO_CODE_UNIQUE_CONSTRAINT)) {
    throw new DomainError('PROMO_CODE_TAKEN', 'Promo code is already used in this business');
  }
  throw error;
}

/**
 * Insert values of a promo code row.
 *
 * @remarks `code` is stored normalized (trimmed, upper-case) and `discountValue` is a percent (`1..100`) or kopecks (`> 0`). See {@link http://localhost:3002/docs/features/promo-codes#model | Promo code model}.
 */
export interface CreatePromoCodeRowInput {
  readonly businessId: string;
  readonly code: string;
  readonly discountType: DiscountType;
  readonly discountValue: number;
  readonly validFrom: Date | null;
  readonly validTo: Date | null;
  readonly maxUses: number | null;
  readonly minBookingAmount: number | null;
  readonly isActive: boolean;
}

/**
 * Full set of mutable promo code fields written by {@link PromoCodesRepository.updateById}.
 *
 * @remarks Usage counters (`used_count`) are never edited directly by the admin API; they change only through booking redemption and release. See {@link http://localhost:3002/docs/features/promo-codes#limits | Promo code limits}.
 */
export interface UpdatePromoCodeRowValues {
  readonly code: string;
  readonly discountType: DiscountType;
  readonly discountValue: number;
  readonly validFrom: Date | null;
  readonly validTo: Date | null;
  readonly maxUses: number | null;
  readonly minBookingAmount: number | null;
  readonly isActive: boolean;
}

/**
 * Tenant-scoped repository of promo codes.
 *
 * @remarks Every query filters by `business_id`; code uniqueness per business is backed by the unique index
 * `promo_codes_business_code_unique`. Usage limit reservation and promo redemption rows are written inside booking
 * transactions in `BookingsRepository`, so the limit stays consistent under concurrent bookings. See
 * {@link http://localhost:3002/docs/features/promo-codes | Promo codes}.
 */
@Injectable()
export class PromoCodesRepository {
  constructor(private readonly databaseService: DatabaseService) {}

  /**
   * Lists promo codes of the business.
   *
   * @param businessId - Business id from the tenant scope.
   * @returns Promo code rows ordered by creation instant descending, then by code.
   * @remarks See {@link http://localhost:3002/docs/features/promo-codes#api | Promo code API}.
   */
  async listByBusiness(businessId: string): Promise<PromoCodeRow[]> {
    return this.databaseService.db
      .select()
      .from(promoCodes)
      .where(eq(promoCodes.businessId, businessId))
      .orderBy(desc(promoCodes.createdAt), asc(promoCodes.code));
  }

  /**
   * Finds a promo code of the business by id.
   *
   * @param businessId - Business id from the tenant scope.
   * @param promoCodeId - Promo code id.
   * @returns Promo code row or `undefined` when the code does not exist in this business.
   * @remarks See {@link http://localhost:3002/docs/features/promo-codes#api | Promo code API}.
   */
  async findById(businessId: string, promoCodeId: string): Promise<PromoCodeRow | undefined> {
    const promoCodeRows = await this.databaseService.db
      .select()
      .from(promoCodes)
      .where(and(eq(promoCodes.businessId, businessId), eq(promoCodes.id, promoCodeId)))
      .limit(1);

    return promoCodeRows[0];
  }

  /**
   * Finds a promo code of the business by normalized code.
   *
   * @param businessId - Business id from the tenant scope.
   * @param normalizedCode - Trimmed upper-case promo code.
   * @returns Promo code row or `undefined` when the code does not exist in this business.
   * @remarks See {@link http://localhost:3002/docs/features/promo-codes#eligibility | Promo code eligibility}.
   */
  async findByCode(businessId: string, normalizedCode: string): Promise<PromoCodeRow | undefined> {
    const promoCodeRows = await this.databaseService.db
      .select()
      .from(promoCodes)
      .where(and(eq(promoCodes.businessId, businessId), eq(promoCodes.code, normalizedCode)))
      .limit(1);

    return promoCodeRows[0];
  }

  /**
   * Inserts a promo code.
   *
   * @param promoCodeInput - Insert values of the new promo code.
   * @returns Inserted promo code row.
   * @throws {DomainError} `PROMO_CODE_TAKEN` when a concurrent request inserted the same code in the business.
   * @remarks `used_count` starts at `0` (`default 0` in the schema). See {@link http://localhost:3002/docs/features/promo-codes#model | Promo code model}.
   */
  async create(promoCodeInput: CreatePromoCodeRowInput): Promise<PromoCodeRow> {
    try {
      const insertedRows = await this.databaseService.db
        .insert(promoCodes)
        .values({
          businessId: promoCodeInput.businessId,
          code: promoCodeInput.code,
          discountType: promoCodeInput.discountType,
          discountValue: promoCodeInput.discountValue,
          validFrom: promoCodeInput.validFrom,
          validTo: promoCodeInput.validTo,
          maxUses: promoCodeInput.maxUses,
          minBookingAmount: promoCodeInput.minBookingAmount,
          isActive: promoCodeInput.isActive,
        })
        .returning();

      const createdPromoCode = insertedRows[0];
      if (createdPromoCode === undefined) {
        throw new Error('Failed to create promo code');
      }
      return createdPromoCode;
    } catch (error) {
      mapPromoCodeUniqueViolation(error);
    }
  }

  /**
   * Updates all mutable fields of a promo code of the business.
   *
   * @param businessId - Business id from the tenant scope.
   * @param promoCodeId - Promo code id.
   * @param promoCodeValues - Merged values of the promo code.
   * @returns Updated promo code row or `undefined` when the code does not exist in this business.
   * @throws {DomainError} `PROMO_CODE_TAKEN` when the new code conflicts with another code of the business.
   * @remarks See {@link http://localhost:3002/docs/features/promo-codes#api | Promo code API}.
   */
  async updateById(
    businessId: string,
    promoCodeId: string,
    promoCodeValues: UpdatePromoCodeRowValues,
  ): Promise<PromoCodeRow | undefined> {
    try {
      const updatedRows = await this.databaseService.db
        .update(promoCodes)
        .set({
          code: promoCodeValues.code,
          discountType: promoCodeValues.discountType,
          discountValue: promoCodeValues.discountValue,
          validFrom: promoCodeValues.validFrom,
          validTo: promoCodeValues.validTo,
          maxUses: promoCodeValues.maxUses,
          minBookingAmount: promoCodeValues.minBookingAmount,
          isActive: promoCodeValues.isActive,
          updatedAt: new Date(),
        })
        .where(and(eq(promoCodes.businessId, businessId), eq(promoCodes.id, promoCodeId)))
        .returning();

      return updatedRows[0];
    } catch (error) {
      mapPromoCodeUniqueViolation(error);
    }
  }
}
