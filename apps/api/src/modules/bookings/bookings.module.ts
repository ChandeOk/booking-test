import { Module } from '@nestjs/common';
import { BusinessesModule } from '../businesses/businesses.module';
import { HallsModule } from '../halls/halls.module';
import { PricingModule } from '../pricing/pricing.module';
import { PromoCodesModule } from '../promo-codes/promo-codes.module';
import { BookingsController } from './bookings.controller';
import { BookingsRepository } from './bookings.repository';
import { BookingsService } from './bookings.service';
import { MeBookingsController } from './me-bookings.controller';
import { PublicBookingsController } from './public-bookings.controller';

/**
 * Bookings module: admin bookings (create, reschedule, cancel), public booking page endpoints and the client account.
 *
 * @remarks Imports `BusinessesModule` (tenant guard repository and business lookups), `HallsModule` (hall and
 * schedule access) and `PricingModule` (quote engine and fallback rates). `UsersRepository` comes from the global
 * `AuthModule` and is used to link admin bookings by client phone. Guards come from the global `AuthModule`.
 * See {@link http://localhost:3002/docs/features/booking-rules | Booking rules},
 * {@link http://localhost:3002/docs/features/public-booking | Public booking} and
 * {@link http://localhost:3002/docs/features/client-account | Client account}.
 */
@Module({
  imports: [BusinessesModule, HallsModule, PricingModule, PromoCodesModule],
  controllers: [BookingsController, PublicBookingsController, MeBookingsController],
  providers: [BookingsService, BookingsRepository],
})
export class BookingsModule {}
