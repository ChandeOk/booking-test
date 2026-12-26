import { Module } from '@nestjs/common';
import { BusinessesController } from './businesses.controller';
import { BusinessesRepository } from './businesses.repository';
import { BusinessesService } from './businesses.service';
import { BusinessOwnerGuard } from './guards/business-owner.guard';

/**
 * Businesses module: tenant repositories, business use cases and HTTP endpoints (`/api/businesses/*`).
 *
 * @remarks `BusinessesRepository` is exported for `AuthModule` (memberships on `me`/`verify`) and `BusinessMemberGuard`.
 * `AuthGuard` and `BusinessMemberGuard` come from the global `AuthModule`, so this module can use them without a circular import.
 * See {@link http://localhost:3002/docs/features/businesses-and-halls | Businesses and halls}.
 */
@Module({
  controllers: [BusinessesController],
  providers: [BusinessesRepository, BusinessesService, BusinessOwnerGuard],
  exports: [BusinessesRepository],
})
export class BusinessesModule {}
