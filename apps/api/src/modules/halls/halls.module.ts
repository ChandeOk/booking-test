import { Module } from '@nestjs/common';
import { BusinessesModule } from '../businesses/businesses.module';
import { HallsController } from './halls.controller';
import { HallsRepository } from './halls.repository';
import { HallsService } from './halls.service';

/**
 * Halls module: tenant-scoped halls CRUD, soft deletion and weekly schedules (`/api/businesses/:businessId/halls/*`).
 *
 * @remarks Guards (`AuthGuard`, `BusinessMemberGuard`) are provided by the global `AuthModule`; `BusinessesModule`
 * is imported so `BusinessMemberGuard` can resolve `BusinessesRepository` inside this module's context.
 * See {@link http://localhost:3002/docs/features/businesses-and-halls | Businesses and halls} and {@link http://localhost:3002/docs/features/schedule | Schedule}.
 */
@Module({
  imports: [BusinessesModule],
  controllers: [HallsController],
  providers: [HallsService, HallsRepository],
  exports: [HallsService, HallsRepository],
})
export class HallsModule {}
