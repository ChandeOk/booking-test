import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import type { BusinessMembership } from '@booking/contracts';
import {
  Controller,
  Get,
  type INestApplication,
  StandardSchemaValidationPipe,
} from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ApiExceptionFilter } from '../../common/errors/api-exception.filter';
import { requestContextMiddleware } from '../../common/http/request-context.middleware';
import type { RequestActor } from '../../common/tenant/tenant-scope';
import { createValidationExceptionFactory } from '../../common/validation/validation-exception.factory';
import type { OtpChallengeRow, UserRow } from '../../database/schema';
import { BusinessesRepository } from '../businesses/businesses.repository';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { CurrentUser } from './decorators/current-user.decorator';
import { AuthGuard } from './guards/auth.guard';
import { OtpRepository } from './otp.repository';
import { SessionService } from './session.service';
import { UsersRepository } from './users.repository';

const testSessionSecret = 'test-session-secret-with-32-characters!!';

class InMemoryOtpRepository {
  readonly challenges: OtpChallengeRow[] = [];

  async findLatestChallengeByPhone(phone: string): Promise<OtpChallengeRow | undefined> {
    const phoneChallenges = this.challenges
      .filter((challenge) => challenge.phone === phone)
      .sort((leftChallenge, rightChallenge) => {
        const createdAtDifference =
          rightChallenge.createdAt.getTime() - leftChallenge.createdAt.getTime();
        if (createdAtDifference !== 0) {
          return createdAtDifference;
        }
        return rightChallenge.id.localeCompare(leftChallenge.id);
      });
    return phoneChallenges[0];
  }

  async createChallenge(challengeInput: {
    phone: string;
    codeHash: string;
    expiresAt: Date;
  }): Promise<OtpChallengeRow> {
    const createdChallenge: OtpChallengeRow = {
      id: randomUUID(),
      phone: challengeInput.phone,
      codeHash: challengeInput.codeHash,
      expiresAt: challengeInput.expiresAt,
      attempts: 0,
      consumedAt: null,
      createdAt: new Date(),
    };
    this.challenges.push(createdChallenge);
    return createdChallenge;
  }

  async incrementAttempts(challengeId: string): Promise<void> {
    const challenge = this.challenges.find((storedChallenge) => storedChallenge.id === challengeId);
    if (challenge !== undefined) {
      challenge.attempts += 1;
    }
  }

  async consumeChallenge(challengeId: string, consumedAt: Date): Promise<boolean> {
    const challenge = this.challenges.find(
      (storedChallenge) =>
        storedChallenge.id === challengeId && storedChallenge.consumedAt === null,
    );
    if (challenge === undefined) {
      return false;
    }
    challenge.consumedAt = consumedAt;
    return true;
  }
}

class InMemoryUsersRepository {
  readonly users: UserRow[] = [];

  async findById(userId: string): Promise<UserRow | undefined> {
    return this.users.find((user) => user.id === userId);
  }

  async findByPhone(phone: string): Promise<UserRow | undefined> {
    return this.users.find((user) => user.phone === phone);
  }

  async findOrCreateByPhone(phone: string): Promise<UserRow> {
    const existingUser = await this.findByPhone(phone);
    if (existingUser !== undefined) {
      return existingUser;
    }
    const now = new Date();
    const createdUser: UserRow = {
      id: randomUUID(),
      phone,
      name: null,
      createdAt: now,
      updatedAt: now,
    };
    this.users.push(createdUser);
    return createdUser;
  }
}

class InMemoryBusinessesRepository {
  readonly membershipsByUserId = new Map<string, BusinessMembership[]>();

  async isMember(): Promise<boolean> {
    return false;
  }

  async listMembershipsForUser(userId: string): Promise<BusinessMembership[]> {
    return this.membershipsByUserId.get(userId) ?? [];
  }
}

@Controller('protected-probe')
class ProtectedProbeController {
  @Get()
  getProbe(@CurrentUser() actor: RequestActor): { actor: RequestActor } {
    return { actor };
  }
}

function getCookiePair(setCookieHeader: string | string[] | undefined, cookieName: string): string {
  const cookieHeaders = Array.isArray(setCookieHeader) ? setCookieHeader : [setCookieHeader ?? ''];
  const cookieHeader = cookieHeaders.find((header) => header.startsWith(`${cookieName}=`));
  if (cookieHeader === undefined) {
    throw new Error(`Cookie ${cookieName} was not set`);
  }
  return cookieHeader.split(';')[0] ?? '';
}

describe('Auth HTTP flow', () => {
  let app: INestApplication;
  let otpRepository: InMemoryOtpRepository;
  let usersRepository: InMemoryUsersRepository;
  let businessesRepository: InMemoryBusinessesRepository;

  beforeAll(async () => {
    otpRepository = new InMemoryOtpRepository();
    usersRepository = new InMemoryUsersRepository();
    businessesRepository = new InMemoryBusinessesRepository();

    const moduleRef = await Test.createTestingModule({
      imports: [
        JwtModule.register({
          secret: testSessionSecret,
          signOptions: { expiresIn: '30d' },
        }),
      ],
      controllers: [AuthController, ProtectedProbeController],
      providers: [
        AuthService,
        SessionService,
        { provide: OtpRepository, useValue: otpRepository },
        { provide: UsersRepository, useValue: usersRepository },
        { provide: BusinessesRepository, useValue: businessesRepository },
        { provide: APP_GUARD, useClass: AuthGuard },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    app.use(requestContextMiddleware);
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new StandardSchemaValidationPipe({
        exceptionFactory: createValidationExceptionFactory(),
      }),
    );
    app.useGlobalFilters(new ApiExceptionFilter());
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('runs request → verify → me → logout for a new user', async () => {
    const rawPhone = '8 (900) 000-00-01';
    const requestResponse = await request(app.getHttpServer())
      .post('/api/auth/otp/request')
      .send({ phone: rawPhone })
      .expect(200);

    expect(requestResponse.body).toEqual({
      expiresAt: expect.any(String),
      resendAfterSeconds: 60,
    });
    expect(otpRepository.challenges).toHaveLength(1);
    expect(otpRepository.challenges[0]?.phone).toBe('+79000000001');
    expect(otpRepository.challenges[0]?.codeHash).not.toContain('0000');

    const cooldownResponse = await request(app.getHttpServer())
      .post('/api/auth/otp/request')
      .send({ phone: rawPhone })
      .expect(429);
    expect(cooldownResponse.body.code).toBe('OTP_RESEND_COOLDOWN');
    expect(cooldownResponse.body.details.retryAfterSeconds).toBeGreaterThan(0);

    const wrongCodeResponse = await request(app.getHttpServer())
      .post('/api/auth/otp/verify')
      .send({ phone: rawPhone, code: '1234' })
      .expect(400);
    expect(wrongCodeResponse.body.code).toBe('OTP_INVALID_CODE');
    expect(otpRepository.challenges[0]?.attempts).toBe(1);

    const verifyResponse = await request(app.getHttpServer())
      .post('/api/auth/otp/verify')
      .send({ phone: '+7 900 000 00 01', code: '0000' })
      .expect(200);
    expect(verifyResponse.body).toMatchObject({
      user: { phone: '+79000000001', name: null },
      memberships: [],
    });
    expect(verifyResponse.body.user.id).toEqual(expect.any(String));

    const setCookieHeader = verifyResponse.headers['set-cookie'] as unknown as string[] | undefined;
    const sessionCookieHeader = (setCookieHeader ?? []).find((header) =>
      header.startsWith('session='),
    );
    expect(sessionCookieHeader).toBeDefined();
    expect(sessionCookieHeader).toMatch(/HttpOnly/i);
    expect(sessionCookieHeader).toMatch(/SameSite=Lax/i);
    expect(sessionCookieHeader).toMatch(/Max-Age=2592000/);
    expect(sessionCookieHeader).toMatch(/Path=\//);
    const sessionCookie = getCookiePair(setCookieHeader, 'session');

    const meResponse = await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Cookie', sessionCookie)
      .expect(200);
    expect(meResponse.body).toEqual(verifyResponse.body);

    const unauthorizedMeResponse = await request(app.getHttpServer())
      .get('/api/auth/me')
      .expect(401);
    expect(unauthorizedMeResponse.body.code).toBe('UNAUTHORIZED');

    const tamperedSessionResponse = await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Cookie', 'session=not-a-jwt')
      .expect(401);
    expect(tamperedSessionResponse.body.code).toBe('UNAUTHORIZED');

    const probeResponse = await request(app.getHttpServer())
      .get('/api/protected-probe')
      .set('Cookie', sessionCookie)
      .expect(200);
    expect(probeResponse.body.actor).toEqual({
      userId: verifyResponse.body.user.id,
      phone: '+79000000001',
    });
    await request(app.getHttpServer()).get('/api/protected-probe').expect(401);

    const logoutResponse = await request(app.getHttpServer())
      .post('/api/auth/logout')
      .set('Cookie', sessionCookie)
      .expect(204);
    const clearedCookieHeader = getCookiePair(
      logoutResponse.headers['set-cookie'] as unknown as string[] | undefined,
      'session',
    );
    expect(clearedCookieHeader).toBe('session=');

    const reusedCodeResponse = await request(app.getHttpServer())
      .post('/api/auth/otp/verify')
      .send({ phone: '+79000000001', code: '0000' })
      .expect(400);
    expect(reusedCodeResponse.body.code).toBe('OTP_INVALID_CODE');
  });

  it('locks verification after five wrong attempts', async () => {
    const phone = '+79000000002';
    await request(app.getHttpServer()).post('/api/auth/otp/request').send({ phone }).expect(200);

    for (let attempt = 0; attempt < 5; attempt += 1) {
      const attemptResponse = await request(app.getHttpServer())
        .post('/api/auth/otp/verify')
        .send({ phone, code: '9999' })
        .expect(400);
      expect(attemptResponse.body.code).toBe('OTP_INVALID_CODE');
    }

    const lockedResponse = await request(app.getHttpServer())
      .post('/api/auth/otp/verify')
      .send({ phone, code: '0000' })
      .expect(429);
    expect(lockedResponse.body.code).toBe('OTP_TOO_MANY_ATTEMPTS');
  });

  it('rejects an expired code and allows a resend after the cooldown', async () => {
    const phone = '+79000000003';
    await request(app.getHttpServer()).post('/api/auth/otp/request').send({ phone }).expect(200);
    const firstChallenge = otpRepository.challenges.find((challenge) => challenge.phone === phone);
    expect(firstChallenge).toBeDefined();
    if (firstChallenge === undefined) {
      return;
    }
    firstChallenge.expiresAt = new Date(Date.now() - 1000);

    const expiredResponse = await request(app.getHttpServer())
      .post('/api/auth/otp/verify')
      .send({ phone, code: '0000' })
      .expect(400);
    expect(expiredResponse.body.code).toBe('OTP_EXPIRED');

    firstChallenge.createdAt = new Date(Date.now() - 120_000);
    await request(app.getHttpServer()).post('/api/auth/otp/request').send({ phone }).expect(200);
    expect(otpRepository.challenges.filter((challenge) => challenge.phone === phone)).toHaveLength(
      2,
    );
  });

  it('returns memberships and reuses the same user on repeated sign-in', async () => {
    const phone = '+79000000004';
    const firstLogin = await request(app.getHttpServer())
      .post('/api/auth/otp/verify')
      .send({ phone, code: '0000' })
      .expect(400);
    expect(firstLogin.body.code).toBe('OTP_INVALID_CODE');

    await request(app.getHttpServer()).post('/api/auth/otp/request').send({ phone }).expect(200);
    const firstVerify = await request(app.getHttpServer())
      .post('/api/auth/otp/verify')
      .send({ phone, code: '0000' })
      .expect(200);
    const userId = firstVerify.body.user.id as string;
    businessesRepository.membershipsByUserId.set(userId, [
      {
        businessId: '00000000-0000-4000-8000-000000000001',
        businessName: 'Demo Studio',
        role: 'owner',
      },
    ]);

    const firstSessionCookie = getCookiePair(
      firstVerify.headers['set-cookie'] as unknown as string[] | undefined,
      'session',
    );
    const meResponse = await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Cookie', firstSessionCookie)
      .expect(200);
    expect(meResponse.body.memberships).toEqual([
      {
        businessId: '00000000-0000-4000-8000-000000000001',
        businessName: 'Demo Studio',
        role: 'owner',
      },
    ]);

    const latestChallenge = otpRepository.challenges.find(
      (challenge) => challenge.phone === phone && challenge.consumedAt !== null,
    );
    expect(latestChallenge).toBeDefined();
    if (latestChallenge !== undefined) {
      latestChallenge.createdAt = new Date(Date.now() - 120_000);
    }
    await request(app.getHttpServer()).post('/api/auth/otp/request').send({ phone }).expect(200);
    const secondVerify = await request(app.getHttpServer())
      .post('/api/auth/otp/verify')
      .send({ phone, code: '0000' })
      .expect(200);
    expect(secondVerify.body.user.id).toBe(userId);
    expect(secondVerify.body.memberships).toHaveLength(1);
    expect(usersRepository.users.filter((user) => user.phone === phone)).toHaveLength(1);
  });

  it('returns VALIDATION_FAILED for a malformed phone', async () => {
    const validationResponse = await request(app.getHttpServer())
      .post('/api/auth/otp/request')
      .set('X-Request-Id', 'invalid-phone')
      .send({ phone: 'not-a-phone' })
      .expect(400);

    expect(validationResponse.body).toMatchObject({
      code: 'VALIDATION_FAILED',
      requestId: 'invalid-phone',
      details: [expect.objectContaining({ path: 'phone', message: expect.any(String) })],
    });
  });
});
