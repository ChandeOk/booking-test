import { Module } from '@nestjs/common';
import { BusinessesModule } from '../businesses/businesses.module';
import { PromoCodesController } from './promo-codes.controller';
import { PromoCodesRepository } from './promo-codes.repository';
import { PromoCodesService } from './promo-codes.service';

/**
 * Promo codes module: admin promo code CRUD and promo code resolution for quotes and bookings.
 *
 * @remarks Imports `BusinessesModule` (repository for `BusinessMemberGuard`). `PromoCodesService` is exported for
 * `PricingModule` (admin/public quote with `promoCode`) and `BookingsModule` (discount on create/reschedule, usage
 * release on cancel). Guards come from the global `AuthModule`. See
 * {@link http://localhost:3002/docs/features/promo-codes | Promo codes}.
 */
@Module({
  imports: [BusinessesModule],
  controllers: [PromoCodesController],
  providers: [PromoCodesService, PromoCodesRepository],
  exports: [PromoCodesService],
})
export class PromoCodesModule {}
