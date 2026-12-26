import { Module } from '@nestjs/common';
import { DatabaseModule } from './database/database.module';
import { HealthModule } from './health/health.module';
import { AuthModule } from './modules/auth/auth.module';
import { BookingsModule } from './modules/bookings/bookings.module';
import { BusinessesModule } from './modules/businesses/businesses.module';
import { HallsModule } from './modules/halls/halls.module';
import { IntegrationsModule } from './modules/integrations/integrations.module';
import { PricingModule } from './modules/pricing/pricing.module';
import { PromoCodesModule } from './modules/promo-codes/promo-codes.module';

/**
 * Root module of the booking API. Feature modules are added stage by stage.
 *
 * @remarks See {@link http://localhost:3002/docs/architecture/overview | Architecture overview}.
 */
@Module({
  imports: [
    DatabaseModule,
    HealthModule,
    AuthModule,
    BusinessesModule,
    HallsModule,
    PromoCodesModule,
    PricingModule,
    BookingsModule,
    IntegrationsModule,
  ],
})
export class AppModule {}
