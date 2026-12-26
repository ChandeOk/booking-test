import { Module } from '@nestjs/common';
import { BusinessesModule } from '../businesses/businesses.module';
import { HallsModule } from '../halls/halls.module';
import { PricingModule } from '../pricing/pricing.module';
import { BookingsController } from './bookings.controller';
import { BookingsRepository } from './bookings.repository';
import { BookingsService } from './bookings.service';

/**
 * Bookings module: admin bookings (create, reschedule, cancel), calendar list and hall availability.
 *
 * @remarks Imports `BusinessesModule` (tenant membership guard repository and business timezone lookup),
 * `HallsModule` (hall and schedule access) and `PricingModule` (quote engine used for validation and pricing).
 * Guards come from the global `AuthModule`. See {@link http://localhost:3002/docs/features/booking-rules | Booking rules}.
 */
@Module({
  imports: [BusinessesModule, HallsModule, PricingModule],
  controllers: [BookingsController],
  providers: [BookingsService, BookingsRepository],
})
export class BookingsModule {}
