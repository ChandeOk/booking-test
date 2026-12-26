import { Module } from '@nestjs/common';
import { BusinessesModule } from '../businesses/businesses.module';
import { HallsModule } from '../halls/halls.module';
import { PricingController, PublicPricingController } from './pricing.controller';
import { PricingService } from './pricing.service';
import { PricingRulesRepository } from './pricing-rules.repository';

/**
 * Pricing module: hall pricing rule CRUD, validation, pricing engine and admin/public quote endpoints.
 *
 * @remarks Imports `BusinessesModule` (repository for `BusinessMemberGuard` and business timezone/slug lookups) and
 * `HallsModule` (hall and schedule access). `PricingService` is exported for `BookingsModule`, which reuses the quote
 * engine for booking pricing and validation. Guards come from the global `AuthModule`. See
 * {@link http://localhost:3002/docs/features/pricing | Pricing}.
 */
@Module({
  imports: [BusinessesModule, HallsModule],
  controllers: [PricingController, PublicPricingController],
  providers: [PricingService, PricingRulesRepository],
  exports: [PricingService, PricingRulesRepository],
})
export class PricingModule {}
