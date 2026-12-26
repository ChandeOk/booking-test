import { z } from 'zod';
import { isoDateTimeSchema, minorUnitsSchema, promoCodeValueSchema, uuidSchema } from './common.js';
import { discountTypeSchema } from './enums.js';

/**
 * Request body of `POST /api/businesses/:businessId/promo-codes`.
 *
 * @remarks Percent discount is 1–100; fixed discount is a positive amount in kopecks. See {@link http://localhost:3002/docs/features/promo-codes | Promo codes}.
 */
export const createPromoCodeSchema = z
  .object({
    code: promoCodeValueSchema,
    discountType: discountTypeSchema,
    discountValue: z.number().int().positive(),
    validFrom: isoDateTimeSchema.nullable().optional(),
    validTo: isoDateTimeSchema.nullable().optional(),
    maxUses: z.number().int().positive().nullable().optional(),
    minBookingAmount: minorUnitsSchema.nullable().optional(),
    isActive: z.boolean().optional(),
  })
  .superRefine((promoCode, ctx) => {
    if (promoCode.discountType === 'percent' && promoCode.discountValue > 100) {
      ctx.addIssue({
        code: 'custom',
        path: ['discountValue'],
        message: 'Percent discount must be between 1 and 100',
      });
    }
    if (
      promoCode.validFrom !== null &&
      promoCode.validFrom !== undefined &&
      promoCode.validTo !== null &&
      promoCode.validTo !== undefined &&
      new Date(promoCode.validFrom).getTime() >= new Date(promoCode.validTo).getTime()
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['validTo'],
        message: 'validTo must be after validFrom',
      });
    }
  });

/**
 * Input of `POST /api/businesses/:businessId/promo-codes`.
 *
 * @remarks See {@link http://localhost:3002/docs/features/promo-codes | Promo codes}.
 */
export type CreatePromoCodeInput = z.infer<typeof createPromoCodeSchema>;

/**
 * Request body of `PATCH /api/businesses/:businessId/promo-codes/:promoCodeId`.
 *
 * @remarks The service validates the merged promo code (`percent <= 100`, `validTo > validFrom`). See {@link http://localhost:3002/docs/features/promo-codes | Promo codes}.
 */
export const updatePromoCodeSchema = z
  .object({
    code: promoCodeValueSchema.optional(),
    discountType: discountTypeSchema.optional(),
    discountValue: z.number().int().positive().optional(),
    validFrom: isoDateTimeSchema.nullable().optional(),
    validTo: isoDateTimeSchema.nullable().optional(),
    maxUses: z.number().int().positive().nullable().optional(),
    minBookingAmount: minorUnitsSchema.nullable().optional(),
    isActive: z.boolean().optional(),
  })
  .superRefine((promoCode, ctx) => {
    if (
      promoCode.discountType === 'percent' &&
      promoCode.discountValue !== undefined &&
      promoCode.discountValue > 100
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['discountValue'],
        message: 'Percent discount must be between 1 and 100',
      });
    }
    if (
      promoCode.validFrom !== null &&
      promoCode.validFrom !== undefined &&
      promoCode.validTo !== null &&
      promoCode.validTo !== undefined &&
      new Date(promoCode.validFrom).getTime() >= new Date(promoCode.validTo).getTime()
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['validTo'],
        message: 'validTo must be after validFrom',
      });
    }
  });

/**
 * Input of `PATCH /api/businesses/:businessId/promo-codes/:promoCodeId`.
 *
 * @remarks See {@link http://localhost:3002/docs/features/promo-codes | Promo codes}.
 */
export type UpdatePromoCodeInput = z.infer<typeof updatePromoCodeSchema>;

/**
 * Promo code entity as returned by the admin API.
 *
 * @remarks See {@link http://localhost:3002/docs/features/promo-codes | Promo codes}.
 */
export const promoCodeSchema = z.object({
  id: uuidSchema,
  businessId: uuidSchema,
  code: z.string(),
  discountType: discountTypeSchema,
  discountValue: z.number().int().positive(),
  validFrom: isoDateTimeSchema.nullable(),
  validTo: isoDateTimeSchema.nullable(),
  maxUses: z.number().int().positive().nullable(),
  usedCount: z.number().int().min(0),
  minBookingAmount: minorUnitsSchema.nullable(),
  isActive: z.boolean(),
  createdAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema,
});

/**
 * Promo code entity returned by the admin API.
 *
 * @remarks See {@link http://localhost:3002/docs/features/promo-codes | Promo codes}.
 */
export type PromoCode = z.infer<typeof promoCodeSchema>;
