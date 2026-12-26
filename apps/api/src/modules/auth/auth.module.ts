import { Global, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { getEnv } from '../../config/env';
import { BusinessesModule } from '../businesses/businesses.module';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { AuthGuard } from './guards/auth.guard';
import { BusinessMemberGuard } from './guards/business-member.guard';
import { OtpRepository } from './otp.repository';
import { SESSION_TTL_DAYS, SessionService } from './session.service';
import { UsersRepository } from './users.repository';

/**
 * Authentication module: phone OTP (`0000`), JWT cookie sessions, the global `AuthGuard` (`APP_GUARD`)
 * and the tenant `BusinessMemberGuard` for `:businessId` routes.
 *
 * @remarks Marked `@Global()` so tenant modules (`BusinessesModule`, `HallsModule`) can use
 * `@UseGuards(AuthGuard, BusinessMemberGuard)` without importing `AuthModule` (which imports `BusinessesModule`
 * for memberships and would otherwise create a circular dependency). See {@link http://localhost:3002/docs/features/auth | Authentication}.
 */
@Global()
@Module({
  imports: [
    JwtModule.registerAsync({
      useFactory: () => ({
        secret: getEnv().SESSION_SECRET,
        signOptions: { expiresIn: `${SESSION_TTL_DAYS}d` },
      }),
    }),
    BusinessesModule,
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    SessionService,
    OtpRepository,
    UsersRepository,
    AuthGuard,
    BusinessMemberGuard,
    { provide: APP_GUARD, useClass: AuthGuard },
  ],
  exports: [AuthGuard, BusinessMemberGuard, SessionService, UsersRepository],
})
export class AuthModule {}
