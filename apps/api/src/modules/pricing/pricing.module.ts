import { Module } from '@nestjs/common';
import { BusinessesModule } from '../businesses/businesses.module';
import { HallsModule } from '../halls/halls.module';
import { PromoCodesModule } from '../promo-codes/promo-codes.module';
import { PricingController, PublicPricingController } from './pricing.controller';
import { PricingService } from './pricing.service';
import { PricingRulesRepository } from './pricing-rules.repository';

/**
 * Pricing module: hall pricing rule CRUD, validation, pricing engine and admin/public quote endpoints.
 *
 * @remarks Imports `BusinessesModule` (repository for `BusinessMemberGuard` and business timezone/slug lookups) and
 * `HallsModule` (hall and schedule access) and `PromoCodesModule` (promo code validation and discount calculation for
 * quotes with `promoCode`). `PricingService` is exported for `BookingsModule`, which reuses the quote engine for
 * booking pricing and validation. Guards come from the global `AuthModule`. See
 * {@link http://localhost:3002/docs/features/pricing | Pricing} and
 * {@link http://localhost:3002/docs/features/promo-codes | Promo codes}.
 */
@Module({
  imports: [BusinessesModule, HallsModule, PromoCodesModule],
  controllers: [PricingController, PublicPricingController],
  providers: [PricingService, PricingRulesRepository],
  exports: [PricingService, PricingRulesRepository],
})
export class PricingModule {}
