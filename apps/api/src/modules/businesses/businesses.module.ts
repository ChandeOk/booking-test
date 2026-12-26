import { Module } from '@nestjs/common';
import { BusinessesRepository } from './businesses.repository';

/**
 * Businesses module: tenant-scoped repositories for businesses and memberships (HTTP endpoints arrive in stage 4).
 *
 * @remarks See {@link http://localhost:3002/docs/architecture/multi-tenancy | Multi-tenancy}.
 */
@Module({
  providers: [BusinessesRepository],
  exports: [BusinessesRepository],
})
export class BusinessesModule {}
