import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import {
  type BusinessMemberRole,
  createDefaultHallSchedule,
  type HallScheduleDay,
} from '@booking/contracts';
import { type INestApplication, StandardSchemaValidationPipe } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ApiExceptionFilter } from '../../common/errors/api-exception.filter';
import { DomainError } from '../../common/errors/domain-error';
import { requestContextMiddleware } from '../../common/http/request-context.middleware';
import { createValidationExceptionFactory } from '../../common/validation/validation-exception.factory';
import type {
  BookingEventRow,
  BookingRow,
  BusinessRow,
  HallRow,
  HallScheduleRow,
  PricingRuleRow,
  PromoCodeRow,
  PromoRedemptionRow,
  UserRow,
} from '../../database/schema';
import { AuthGuard } from '../auth/guards/auth.guard';
import { SessionService } from '../auth/session.service';
import { UsersRepository } from '../auth/users.repository';
import { BusinessesRepository } from '../businesses/businesses.repository';
import { HallsRepository } from '../halls/halls.repository';
import { HallsService } from '../halls/halls.service';
import { PricingService } from '../pricing/pricing.service';
import { PricingRulesRepository } from '../pricing/pricing-rules.repository';
import type {
  CreatePromoCodeRowInput,
  UpdatePromoCodeRowValues,
} from '../promo-codes/promo-codes.repository';
import { PromoCodesRepository } from '../promo-codes/promo-codes.repository';
import { PromoCodesService } from '../promo-codes/promo-codes.service';
import type {
  BookingEventInput,
  BookingRangeFilter,
  ClientBookingJoinedRow,
  ConfirmedBusyIntervalRow,
  CreateBookingRowInput,
  PromoRedemptionInput,
} from './bookings.repository';
import { BookingsRepository } from './bookings.repository';
import { BookingsService } from './bookings.service';
import { MeBookingsController } from './me-bookings.controller';
import { PublicBookingsController } from './public-bookings.controller';

const testSessionSecret = 'test-session-secret-with-32-characters!!';

class InMemoryBusinessesRepository {
  readonly businesses: BusinessRow[] = [];
  readonly memberships: { businessId: string; userId: string; role: BusinessMemberRole }[] = [];

  addBusiness(businessInput: {
    name: string;
    slug: string;
    timezone?: string;
    ownerUserId: string;
  }): BusinessRow {
    const now = new Date();
    const businessRow: BusinessRow = {
      id: randomUUID(),
      name: businessInput.name,
      slug: businessInput.slug,
      timezone: businessInput.timezone ?? 'Europe/Moscow',
      ownerUserId: businessInput.ownerUserId,
      createdAt: now,
      updatedAt: now,
    };
    this.businesses.push(businessRow);
    this.memberships.push({
      businessId: businessRow.id,
      userId: businessInput.ownerUserId,
      role: 'owner',
    });
    return businessRow;
  }

  async findMembershipRole(
    businessId: string,
    userId: string,
  ): Promise<BusinessMemberRole | undefined> {
    return this.memberships.find(
      (membership) => membership.businessId === businessId && membership.userId === userId,
    )?.role;
  }

  async findById(businessId: string): Promise<BusinessRow | undefined> {
    return this.businesses.find((business) => business.id === businessId);
  }

  async findBySlug(slug: string): Promise<BusinessRow | undefined> {
    return this.businesses.find((business) => business.slug === slug);
  }
}

class InMemoryHallsRepository {
  readonly halls: HallRow[] = [];
  readonly schedules: HallScheduleRow[] = [];

  seedHall(hallInput: {
    businessId: string;
    name: string;
    description?: string | null;
    capacity?: number | null;
    isActive?: boolean;
    sortOrder?: number;
    scheduleDays?: readonly HallScheduleDay[];
  }): HallRow {
    const now = new Date();
    const hallRow: HallRow = {
      id: randomUUID(),
      businessId: hallInput.businessId,
      name: hallInput.name,
      description: hallInput.description ?? null,
      capacity: hallInput.capacity ?? null,
      sortOrder: hallInput.sortOrder ?? 0,
      isActive: hallInput.isActive ?? true,
      createdAt: now,
      updatedAt: now,
    };
    this.halls.push(hallRow);
    for (const scheduleDay of hallInput.scheduleDays ?? createDefaultHallSchedule().days) {
      this.schedules.push({
        id: randomUUID(),
        hallId: hallRow.id,
        dayOfWeek: scheduleDay.dayOfWeek,
        isWorking: scheduleDay.isWorking,
        opensAtMinute: scheduleDay.opensAtMinute,
        closesAtMinute: scheduleDay.closesAtMinute,
        createdAt: now,
        updatedAt: now,
      });
    }
    return hallRow;
  }

  async listByBusiness(businessId: string): Promise<HallRow[]> {
    return this.halls
      .filter((hall) => hall.businessId === businessId)
      .sort(
        (leftHall, rightHall) =>
          leftHall.sortOrder - rightHall.sortOrder || leftHall.name.localeCompare(rightHall.name),
      );
  }

  async findById(businessId: string, hallId: string): Promise<HallRow | undefined> {
    return this.halls.find((hall) => hall.businessId === businessId && hall.id === hallId);
  }

  async listScheduleDays(hallId: string): Promise<HallScheduleRow[]> {
    return this.schedules
      .filter((scheduleRow) => scheduleRow.hallId === hallId)
      .sort((leftRow, rightRow) => leftRow.dayOfWeek - rightRow.dayOfWeek);
  }
}

class InMemoryPricingRulesRepository {
  readonly rules: PricingRuleRow[] = [];

  seedRule(ruleInput: {
    businessId: string;
    hallId: string;
    dayOfWeek: number | null;
    startsAtMinute: number;
    endsAtMinute: number;
    durationFromMinutes?: number;
    pricePerHour: number;
    isFallback?: boolean;
  }): PricingRuleRow {
    const now = new Date();
    const ruleRow: PricingRuleRow = {
      id: randomUUID(),
      businessId: ruleInput.businessId,
      hallId: ruleInput.hallId,
      dayOfWeek: ruleInput.dayOfWeek,
      startsAtMinute: ruleInput.startsAtMinute,
      endsAtMinute: ruleInput.endsAtMinute,
      durationFromMinutes: ruleInput.durationFromMinutes ?? 0,
      pricePerHour: ruleInput.pricePerHour,
      isFallback: ruleInput.isFallback ?? false,
      createdAt: now,
      updatedAt: now,
    };
    this.rules.push(ruleRow);
    return ruleRow;
  }

  async listByHall(businessId: string, hallId: string): Promise<PricingRuleRow[]> {
    return this.rules.filter((rule) => rule.businessId === businessId && rule.hallId === hallId);
  }

  async listFallbackByBusiness(businessId: string): Promise<PricingRuleRow[]> {
    return this.rules.filter((rule) => rule.businessId === businessId && rule.isFallback);
  }
}

class InMemoryUsersRepository {
  readonly users: UserRow[] = [];

  seedUser(phone: string): UserRow {
    const now = new Date();
    const userRow: UserRow = {
      id: randomUUID(),
      phone,
      name: null,
      createdAt: now,
      updatedAt: now,
    };
    this.users.push(userRow);
    return userRow;
  }

  async findById(userId: string): Promise<UserRow | undefined> {
    return this.users.find((user) => user.id === userId);
  }

  async findByPhone(phone: string): Promise<UserRow | undefined> {
    return this.users.find((user) => user.phone === phone);
  }

  async findOrCreateByPhone(phone: string): Promise<UserRow> {
    const existingUser = await this.findByPhone(phone);
    return existingUser ?? this.seedUser(phone);
  }
}

class InMemoryPromoCodesRepository {
  readonly promoCodes: PromoCodeRow[] = [];

  seedPromoCode(promoCodeInput: {
    businessId: string;
    code: string;
    discountType?: PromoCodeRow['discountType'];
    discountValue?: number;
    validFrom?: Date | null;
    validTo?: Date | null;
    maxUses?: number | null;
    usedCount?: number;
    minBookingAmount?: number | null;
    isActive?: boolean;
  }): PromoCodeRow {
    const now = new Date();
    const promoCodeRow: PromoCodeRow = {
      id: randomUUID(),
      businessId: promoCodeInput.businessId,
      code: promoCodeInput.code,
      discountType: promoCodeInput.discountType ?? 'percent',
      discountValue: promoCodeInput.discountValue ?? 10,
      validFrom: promoCodeInput.validFrom ?? null,
      validTo: promoCodeInput.validTo ?? null,
      maxUses: promoCodeInput.maxUses ?? null,
      usedCount: promoCodeInput.usedCount ?? 0,
      minBookingAmount: promoCodeInput.minBookingAmount ?? null,
      isActive: promoCodeInput.isActive ?? true,
      createdAt: now,
      updatedAt: now,
    };
    this.promoCodes.push(promoCodeRow);
    return promoCodeRow;
  }

  async listByBusiness(businessId: string): Promise<PromoCodeRow[]> {
    return this.promoCodes
      .filter((promoCode) => promoCode.businessId === businessId)
      .sort(
        (leftPromoCode, rightPromoCode) =>
          rightPromoCode.createdAt.getTime() - leftPromoCode.createdAt.getTime() ||
          leftPromoCode.code.localeCompare(rightPromoCode.code),
      );
  }

  async findById(businessId: string, promoCodeId: string): Promise<PromoCodeRow | undefined> {
    return this.promoCodes.find(
      (promoCode) => promoCode.businessId === businessId && promoCode.id === promoCodeId,
    );
  }

  async findByCode(businessId: string, normalizedCode: string): Promise<PromoCodeRow | undefined> {
    return this.promoCodes.find(
      (promoCode) => promoCode.businessId === businessId && promoCode.code === normalizedCode,
    );
  }

  async create(promoCodeInput: CreatePromoCodeRowInput): Promise<PromoCodeRow> {
    const now = new Date();
    const promoCodeRow: PromoCodeRow = {
      id: randomUUID(),
      ...promoCodeInput,
      usedCount: 0,
      createdAt: now,
      updatedAt: now,
    };
    this.promoCodes.push(promoCodeRow);
    return promoCodeRow;
  }

  async updateById(
    businessId: string,
    promoCodeId: string,
    promoCodeValues: UpdatePromoCodeRowValues,
  ): Promise<PromoCodeRow | undefined> {
    const promoCodeIndex = this.promoCodes.findIndex(
      (promoCode) => promoCode.businessId === businessId && promoCode.id === promoCodeId,
    );
    const existingPromoCode = this.promoCodes[promoCodeIndex];
    if (existingPromoCode === undefined) {
      return undefined;
    }
    const updatedPromoCode: PromoCodeRow = {
      ...existingPromoCode,
      ...promoCodeValues,
      updatedAt: new Date(),
    };
    this.promoCodes[promoCodeIndex] = updatedPromoCode;
    return updatedPromoCode;
  }
}

class InMemoryBookingsRepository {
  readonly bookings: BookingRow[] = [];
  readonly events: BookingEventRow[] = [];
  readonly redemptions: PromoRedemptionRow[] = [];
  private promoCodesRepository: InMemoryPromoCodesRepository | undefined;

  constructor(
    private readonly businessesRepository: InMemoryBusinessesRepository,
    private readonly hallsRepository: InMemoryHallsRepository,
  ) {}

  connectPromoCodesRepository(promoCodesRepository: InMemoryPromoCodesRepository): void {
    this.promoCodesRepository = promoCodesRepository;
  }

  seedBooking(bookingInput: {
    businessId: string;
    hallId: string;
    clientUserId?: string | null;
    clientName?: string;
    clientPhone?: string;
    startsAt: Date;
    endsAt: Date;
    status?: BookingRow['status'];
    source?: BookingRow['source'];
    totalAmount?: number;
  }): BookingRow {
    const now = new Date();
    const totalAmount = bookingInput.totalAmount ?? 150_000;
    const bookingRow: BookingRow = {
      id: randomUUID(),
      businessId: bookingInput.businessId,
      hallId: bookingInput.hallId,
      clientUserId: bookingInput.clientUserId ?? null,
      clientName: bookingInput.clientName ?? 'Клиент',
      clientPhone: bookingInput.clientPhone ?? '+79001234567',
      createdByUserId: null,
      startsAt: bookingInput.startsAt,
      endsAt: bookingInput.endsAt,
      status: bookingInput.status ?? 'confirmed',
      source: bookingInput.source ?? 'public',
      baseAmount: totalAmount,
      discountAmount: 0,
      totalAmount,
      promoCodeId: null,
      version: 1,
      cancelledAt: null,
      createdAt: now,
      updatedAt: now,
    };
    this.bookings.push(bookingRow);
    return bookingRow;
  }

  async listByBusinessInRange(
    businessId: string,
    rangeFilter: BookingRangeFilter,
  ): Promise<BookingRow[]> {
    return this.bookings.filter(
      (booking) =>
        booking.businessId === businessId &&
        booking.startsAt.getTime() < rangeFilter.to.getTime() &&
        booking.endsAt.getTime() > rangeFilter.from.getTime() &&
        (rangeFilter.hallId === undefined || booking.hallId === rangeFilter.hallId),
    );
  }

  async findById(businessId: string, bookingId: string): Promise<BookingRow | undefined> {
    return this.bookings.find(
      (booking) => booking.businessId === businessId && booking.id === bookingId,
    );
  }

  async findConfirmedOverlapping(
    hallId: string,
    startsAt: Date,
    endsAt: Date,
    excludeBookingId?: string,
  ): Promise<BookingRow[]> {
    return this.bookings
      .filter(
        (booking) =>
          booking.hallId === hallId &&
          booking.status === 'confirmed' &&
          booking.startsAt.getTime() < endsAt.getTime() &&
          booking.endsAt.getTime() > startsAt.getTime() &&
          booking.id !== excludeBookingId,
      )
      .sort(
        (leftBooking, rightBooking) =>
          leftBooking.startsAt.getTime() - rightBooking.startsAt.getTime(),
      );
  }

  async listConfirmedIntervalsInRange(
    businessId: string,
    rangeFilter: BookingRangeFilter,
  ): Promise<ConfirmedBusyIntervalRow[]> {
    return this.bookings
      .filter(
        (booking) =>
          booking.businessId === businessId &&
          booking.status === 'confirmed' &&
          booking.startsAt.getTime() < rangeFilter.to.getTime() &&
          booking.endsAt.getTime() > rangeFilter.from.getTime() &&
          (rangeFilter.hallId === undefined || booking.hallId === rangeFilter.hallId),
      )
      .map((booking) => ({
        hallId: booking.hallId,
        startsAt: booking.startsAt,
        endsAt: booking.endsAt,
      }));
  }

  async createWithEvent(
    bookingInput: CreateBookingRowInput,
    eventInput: BookingEventInput,
    promoRedemption?: PromoRedemptionInput,
  ): Promise<BookingRow> {
    const now = new Date();
    const bookingRow: BookingRow = {
      id: randomUUID(),
      ...bookingInput,
      version: 1,
      cancelledAt: null,
      createdAt: now,
      updatedAt: now,
    };
    if (promoRedemption !== undefined) {
      const promoCodeRow = this.promoCodesRepository?.promoCodes.find(
        (promoCode) => promoCode.id === promoRedemption.promoCodeId,
      );
      if (promoCodeRow === undefined) {
        throw new DomainError('PROMO_CODE_NOT_FOUND', 'Promo code not found');
      }
      if (promoCodeRow.maxUses !== null && promoCodeRow.usedCount >= promoCodeRow.maxUses) {
        throw new DomainError('PROMO_CODE_LIMIT_REACHED', 'Promo code usage limit is reached');
      }
      promoCodeRow.usedCount += 1;
      this.redemptions.push({
        id: randomUUID(),
        promoCodeId: promoRedemption.promoCodeId,
        bookingId: bookingRow.id,
        clientUserId: promoRedemption.clientUserId,
        discountAmount: promoRedemption.discountAmount,
        createdAt: now,
        releasedAt: null,
      });
    }
    this.bookings.push(bookingRow);
    this.events.push({
      id: randomUUID(),
      businessId: bookingInput.businessId,
      bookingId: bookingRow.id,
      type: eventInput.type,
      actorType: eventInput.actorType,
      actorUserId: eventInput.actorUserId,
      payload: eventInput.payload,
      createdAt: now,
    });
    return bookingRow;
  }

  async cancelWithEvent(
    businessId: string,
    bookingId: string,
    cancelledAt: Date,
    eventInput: BookingEventInput,
  ): Promise<BookingRow | undefined> {
    const bookingIndex = this.bookings.findIndex(
      (booking) =>
        booking.businessId === businessId &&
        booking.id === bookingId &&
        booking.status === 'confirmed',
    );
    const existingBooking = this.bookings[bookingIndex];
    if (existingBooking === undefined) {
      return undefined;
    }
    const now = new Date();
    const updatedBooking: BookingRow = {
      ...existingBooking,
      status: 'cancelled',
      cancelledAt,
      version: existingBooking.version + 1,
      updatedAt: now,
    };
    this.bookings[bookingIndex] = updatedBooking;
    const redemptionIndex = this.redemptions.findIndex(
      (redemption) => redemption.bookingId === bookingId && redemption.releasedAt === null,
    );
    const existingRedemption = this.redemptions[redemptionIndex];
    if (existingRedemption !== undefined) {
      this.redemptions[redemptionIndex] = { ...existingRedemption, releasedAt: cancelledAt };
      const promoCodeRow = this.promoCodesRepository?.promoCodes.find(
        (promoCode) => promoCode.id === existingRedemption.promoCodeId,
      );
      if (promoCodeRow !== undefined) {
        promoCodeRow.usedCount = Math.max(0, promoCodeRow.usedCount - 1);
      }
    }
    this.events.push({
      id: randomUUID(),
      businessId,
      bookingId,
      type: eventInput.type,
      actorType: eventInput.actorType,
      actorUserId: eventInput.actorUserId,
      payload: eventInput.payload,
      createdAt: now,
    });
    return updatedBooking;
  }

  private joinBooking(booking: BookingRow): ClientBookingJoinedRow {
    const business = this.businessesRepository.businesses.find(
      (candidate) => candidate.id === booking.businessId,
    );
    const hall = this.hallsRepository.halls.find((candidate) => candidate.id === booking.hallId);
    if (business === undefined || hall === undefined) {
      throw new Error('Booking references a missing business or hall');
    }
    return {
      booking,
      businessName: business.name,
      businessSlug: business.slug,
      timezone: business.timezone,
      hallName: hall.name,
    };
  }

  async listByClientUserId(clientUserId: string): Promise<ClientBookingJoinedRow[]> {
    return this.bookings
      .filter((booking) => booking.clientUserId === clientUserId)
      .sort(
        (leftBooking, rightBooking) =>
          leftBooking.startsAt.getTime() - rightBooking.startsAt.getTime() ||
          leftBooking.id.localeCompare(rightBooking.id),
      )
      .map((booking) => this.joinBooking(booking));
  }

  async findClientBookingById(
    clientUserId: string,
    bookingId: string,
  ): Promise<ClientBookingJoinedRow | undefined> {
    const booking = this.bookings.find(
      (candidate) => candidate.clientUserId === clientUserId && candidate.id === bookingId,
    );
    return booking === undefined ? undefined : this.joinBooking(booking);
  }

  async findOwnedBookingById(
    clientUserId: string,
    bookingId: string,
  ): Promise<BookingRow | undefined> {
    return this.bookings.find(
      (candidate) => candidate.clientUserId === clientUserId && candidate.id === bookingId,
    );
  }
}

describe('Public and client account HTTP flow', () => {
  let app: INestApplication;
  let businessesRepository: InMemoryBusinessesRepository;
  let hallsRepository: InMemoryHallsRepository;
  let pricingRulesRepository: InMemoryPricingRulesRepository;
  let bookingsRepository: InMemoryBookingsRepository;
  let promoCodesRepository: InMemoryPromoCodesRepository;
  let usersRepository: InMemoryUsersRepository;
  let sessionService: SessionService;

  let businessAId: string;
  let businessBId: string;
  let hallA1Id: string;
  let hallA2Id: string;
  let hallB1Id: string;
  let clientUserId: string;
  let otherClientUserId: string;
  let clientCookie: string;
  let otherClientCookie: string;

  // Wednesday 2027-02-03 in Moscow time (UTC+3): 10:00–11:00 = 07:00–08:00Z.
  const wednesdayRange = 'from=2027-02-02T21:00:00.000Z&to=2027-02-03T21:00:00.000Z';
  const wednesday10To11 = {
    startsAt: '2027-02-03T07:00:00.000Z',
    endsAt: '2027-02-03T08:00:00.000Z',
  };

  beforeAll(async () => {
    businessesRepository = new InMemoryBusinessesRepository();
    hallsRepository = new InMemoryHallsRepository();
    pricingRulesRepository = new InMemoryPricingRulesRepository();
    bookingsRepository = new InMemoryBookingsRepository(businessesRepository, hallsRepository);
    promoCodesRepository = new InMemoryPromoCodesRepository();
    bookingsRepository.connectPromoCodesRepository(promoCodesRepository);
    usersRepository = new InMemoryUsersRepository();

    const moduleRef = await Test.createTestingModule({
      imports: [
        JwtModule.register({
          secret: testSessionSecret,
          signOptions: { expiresIn: '30d' },
        }),
      ],
      controllers: [PublicBookingsController, MeBookingsController],
      providers: [
        BookingsService,
        PricingService,
        PromoCodesService,
        HallsService,
        SessionService,
        { provide: BusinessesRepository, useValue: businessesRepository },
        { provide: HallsRepository, useValue: hallsRepository },
        { provide: PricingRulesRepository, useValue: pricingRulesRepository },
        { provide: PromoCodesRepository, useValue: promoCodesRepository },
        { provide: BookingsRepository, useValue: bookingsRepository },
        { provide: UsersRepository, useValue: usersRepository },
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
    sessionService = moduleRef.get(SessionService);
  });

  beforeEach(async () => {
    businessesRepository.businesses.length = 0;
    businessesRepository.memberships.length = 0;
    hallsRepository.halls.length = 0;
    hallsRepository.schedules.length = 0;
    pricingRulesRepository.rules.length = 0;
    bookingsRepository.bookings.length = 0;
    bookingsRepository.events.length = 0;
    bookingsRepository.redemptions.length = 0;
    promoCodesRepository.promoCodes.length = 0;
    usersRepository.users.length = 0;

    const businessA = businessesRepository.addBusiness({
      name: 'Studio A',
      slug: 'studio-a',
      ownerUserId: randomUUID(),
    });
    businessAId = businessA.id;
    const businessB = businessesRepository.addBusiness({
      name: 'Studio B',
      slug: 'studio-b',
      timezone: 'Asia/Yekaterinburg',
      ownerUserId: randomUUID(),
    });
    businessBId = businessB.id;

    hallA1Id = hallsRepository.seedHall({
      businessId: businessAId,
      name: 'Hall A1',
      description: 'Сцена и проектор',
      capacity: 40,
    }).id;
    hallA2Id = hallsRepository.seedHall({
      businessId: businessAId,
      name: 'Hall A2',
      isActive: false,
      sortOrder: 1,
    }).id;
    hallB1Id = hallsRepository.seedHall({ businessId: businessBId, name: 'Hall B1' }).id;

    pricingRulesRepository.seedRule({
      businessId: businessAId,
      hallId: hallA1Id,
      dayOfWeek: null,
      startsAtMinute: 0,
      endsAtMinute: 1440,
      pricePerHour: 150_000,
      isFallback: true,
    });
    pricingRulesRepository.seedRule({
      businessId: businessAId,
      hallId: hallA2Id,
      dayOfWeek: null,
      startsAtMinute: 0,
      endsAtMinute: 1440,
      pricePerHour: 100_000,
      isFallback: true,
    });
    pricingRulesRepository.seedRule({
      businessId: businessBId,
      hallId: hallB1Id,
      dayOfWeek: null,
      startsAtMinute: 0,
      endsAtMinute: 1440,
      pricePerHour: 120_000,
      isFallback: true,
    });

    clientUserId = randomUUID();
    otherClientUserId = randomUUID();
    clientCookie = await signIn(clientUserId, '+79001234567');
    otherClientCookie = await signIn(otherClientUserId, '+79007654321');
  });

  afterAll(async () => {
    await app.close();
  });

  async function signIn(userId: string, phone: string): Promise<string> {
    const sessionToken = await sessionService.issueSessionToken({ id: userId, phone, name: null });
    return `session=${sessionToken}`;
  }

  function minutesFromNow(minutesOffset: number): Date {
    const baseMs = Math.floor(Date.now() / 60_000) * 60_000;
    return new Date(baseMs + minutesOffset * 60_000);
  }

  it('serves the public business profile with active halls, schedules and base rates', async () => {
    const profileResponse = await request(app.getHttpServer())
      .get('/api/public/businesses/studio-a')
      .expect(200);

    expect(profileResponse.body).toMatchObject({
      name: 'Studio A',
      slug: 'studio-a',
      timezone: 'Europe/Moscow',
    });
    expect(profileResponse.body.halls).toHaveLength(1);
    expect(profileResponse.body.halls[0]).toMatchObject({
      id: hallA1Id,
      name: 'Hall A1',
      description: 'Сцена и проектор',
      capacity: 40,
      baseHourlyRate: 150_000,
    });
    expect(profileResponse.body.halls[0].schedule.days).toHaveLength(7);
    expect(profileResponse.body.halls[0].schedule.days[0]).toEqual({
      dayOfWeek: 1,
      isWorking: true,
      opensAtMinute: 600,
      closesAtMinute: 1320,
    });
    expect(profileResponse.body).not.toHaveProperty('ownerUserId');
    expect(profileResponse.body.halls[0]).not.toHaveProperty('idle');
    expect(JSON.stringify(profileResponse.body)).not.toContain('ownerUserId');

    const unknownResponse = await request(app.getHttpServer())
      .get('/api/public/businesses/unknown-studio')
      .expect(404);
    expect(unknownResponse.body.code).toBe('BUSINESS_NOT_FOUND');
  });

  it('serves public availability only for active halls', async () => {
    const availabilityResponse = await request(app.getHttpServer())
      .get(`/api/public/businesses/studio-a/availability?${wednesdayRange}`)
      .expect(200);
    expect(availabilityResponse.body.halls).toEqual([
      {
        hallId: hallA1Id,
        hallName: 'Hall A1',
        intervals: [{ from: '2027-02-03T07:00:00.000Z', to: '2027-02-03T19:00:00.000Z' }],
      },
    ]);

    const inactiveHallResponse = await request(app.getHttpServer())
      .get(`/api/public/businesses/studio-a/availability?${wednesdayRange}&hallId=${hallA2Id}`)
      .expect(404);
    expect(inactiveHallResponse.body.code).toBe('HALL_NOT_FOUND');

    const foreignHallResponse = await request(app.getHttpServer())
      .get(`/api/public/businesses/studio-a/availability?${wednesdayRange}&hallId=${hallB1Id}`)
      .expect(404);
    expect(foreignHallResponse.body.code).toBe('HALL_NOT_FOUND');

    const unknownBusinessResponse = await request(app.getHttpServer())
      .get(`/api/public/businesses/unknown-studio/availability?${wednesdayRange}`)
      .expect(404);
    expect(unknownBusinessResponse.body.code).toBe('BUSINESS_NOT_FOUND');

    bookingsRepository.seedBooking({
      businessId: businessAId,
      hallId: hallA1Id,
      clientUserId: otherClientUserId,
      startsAt: new Date('2027-02-03T08:00:00.000Z'),
      endsAt: new Date('2027-02-03T09:00:00.000Z'),
    });
    const bookedAvailabilityResponse = await request(app.getHttpServer())
      .get(`/api/public/businesses/studio-a/availability?${wednesdayRange}&hallId=${hallA1Id}`)
      .expect(200);
    expect(bookedAvailabilityResponse.body.halls[0].intervals).toEqual([
      { from: '2027-02-03T07:00:00.000Z', to: '2027-02-03T08:00:00.000Z' },
      { from: '2027-02-03T09:00:00.000Z', to: '2027-02-03T19:00:00.000Z' },
    ]);
  });

  it('requires a session for public booking and creates a public booking for the client', async () => {
    await request(app.getHttpServer())
      .post('/api/public/businesses/studio-a/bookings')
      .send({ hallId: hallA1Id, ...wednesday10To11, clientName: 'Анна' })
      .expect(401);

    const createResponse = await request(app.getHttpServer())
      .post('/api/public/businesses/studio-a/bookings')
      .set('Cookie', clientCookie)
      .send({
        hallId: hallA1Id,
        ...wednesday10To11,
        clientName: '  Анна  ',
      })
      .expect(201);
    expect(createResponse.body).toMatchObject({
      id: expect.any(String),
      businessId: businessAId,
      hallId: hallA1Id,
      clientUserId,
      clientName: 'Анна',
      clientPhone: '+79001234567',
      createdByUserId: null,
      status: 'confirmed',
      source: 'public',
      baseAmount: 150_000,
      discountAmount: 0,
      totalAmount: 150_000,
      promoCodeId: null,
      version: 1,
    });
    expect(bookingsRepository.events[0]).toMatchObject({
      type: 'created',
      actorType: 'client',
      actorUserId: clientUserId,
      payload: { totalAmount: 150_000, source: 'public', hallId: hallA1Id },
    });

    const conflictResponse = await request(app.getHttpServer())
      .post('/api/public/businesses/studio-a/bookings')
      .set('Cookie', otherClientCookie)
      .send({ hallId: hallA1Id, ...wednesday10To11, clientName: 'Борис' })
      .expect(409);
    expect(conflictResponse.body.code).toBe('BOOKING_SLOT_TAKEN');
    expect(conflictResponse.body.details.conflictingBookingId).toBe(createResponse.body.id);

    // Touching boundary 11:00–12:00 is allowed.
    await request(app.getHttpServer())
      .post('/api/public/businesses/studio-a/bookings')
      .set('Cookie', otherClientCookie)
      .send({
        hallId: hallA1Id,
        startsAt: '2027-02-03T08:00:00.000Z',
        endsAt: '2027-02-03T09:00:00.000Z',
        clientName: 'Борис',
      })
      .expect(201);

    const shortResponse = await request(app.getHttpServer())
      .post('/api/public/businesses/studio-a/bookings')
      .set('Cookie', clientCookie)
      .send({
        hallId: hallA1Id,
        startsAt: '2027-02-03T10:00:00.000Z',
        endsAt: '2027-02-03T10:20:00.000Z',
        clientName: 'Анна',
      })
      .expect(422);
    expect(shortResponse.body.code).toBe('BOOKING_DURATION_OUT_OF_RANGE');

    const earlyResponse = await request(app.getHttpServer())
      .post('/api/public/businesses/studio-a/bookings')
      .set('Cookie', clientCookie)
      .send({
        hallId: hallA1Id,
        startsAt: '2027-02-01T06:00:00.000Z',
        endsAt: '2027-02-01T07:00:00.000Z',
        clientName: 'Анна',
      })
      .expect(422);
    expect(earlyResponse.body.code).toBe('BOOKING_OUTSIDE_WORKING_HOURS');

    const inactiveHallResponse = await request(app.getHttpServer())
      .post('/api/public/businesses/studio-a/bookings')
      .set('Cookie', clientCookie)
      .send({
        hallId: hallA2Id,
        startsAt: '2027-02-04T07:00:00.000Z',
        endsAt: '2027-02-04T08:00:00.000Z',
        clientName: 'Анна',
      })
      .expect(404);
    expect(inactiveHallResponse.body.code).toBe('HALL_NOT_FOUND');

    const foreignHallResponse = await request(app.getHttpServer())
      .post('/api/public/businesses/studio-a/bookings')
      .set('Cookie', clientCookie)
      .send({
        hallId: hallB1Id,
        startsAt: '2027-02-04T07:00:00.000Z',
        endsAt: '2027-02-04T08:00:00.000Z',
        clientName: 'Анна',
      })
      .expect(404);
    expect(foreignHallResponse.body.code).toBe('HALL_NOT_FOUND');
  });

  it('lists the client bookings across businesses with filters and sorting', async () => {
    await request(app.getHttpServer()).get('/api/me/bookings').expect(401);

    const upcomingFirst = bookingsRepository.seedBooking({
      businessId: businessAId,
      hallId: hallA1Id,
      clientUserId,
      clientName: 'Анна',
      startsAt: minutesFromNow(60),
      endsAt: minutesFromNow(120),
      totalAmount: 150_000,
    });
    const upcomingSecond = bookingsRepository.seedBooking({
      businessId: businessBId,
      hallId: hallB1Id,
      clientUserId,
      clientName: 'Анна',
      startsAt: minutesFromNow(180),
      endsAt: minutesFromNow(240),
      totalAmount: 120_000,
    });
    const upcomingOngoing = bookingsRepository.seedBooking({
      businessId: businessAId,
      hallId: hallA1Id,
      clientUserId,
      clientName: 'Анна',
      startsAt: minutesFromNow(90),
      endsAt: minutesFromNow(150),
      totalAmount: 150_000,
    });
    const pastConfirmed = bookingsRepository.seedBooking({
      businessId: businessAId,
      hallId: hallA1Id,
      clientUserId,
      clientName: 'Анна',
      startsAt: minutesFromNow(-180),
      endsAt: minutesFromNow(-120),
    });
    const pastCompleted = bookingsRepository.seedBooking({
      businessId: businessBId,
      hallId: hallB1Id,
      clientUserId,
      clientName: 'Анна',
      status: 'completed',
      startsAt: minutesFromNow(-300),
      endsAt: minutesFromNow(-240),
    });
    const cancelledFuture = bookingsRepository.seedBooking({
      businessId: businessAId,
      hallId: hallA1Id,
      clientUserId,
      clientName: 'Анна',
      status: 'cancelled',
      startsAt: minutesFromNow(300),
      endsAt: minutesFromNow(360),
    });
    const cancelledPast = bookingsRepository.seedBooking({
      businessId: businessAId,
      hallId: hallA1Id,
      clientUserId,
      clientName: 'Анна',
      status: 'cancelled',
      startsAt: minutesFromNow(-400),
      endsAt: minutesFromNow(-340),
    });
    bookingsRepository.seedBooking({
      businessId: businessAId,
      hallId: hallA1Id,
      clientUserId: otherClientUserId,
      clientName: 'Чужой клиент',
      startsAt: minutesFromNow(60),
      endsAt: minutesFromNow(120),
    });

    const defaultResponse = await request(app.getHttpServer())
      .get('/api/me/bookings')
      .set('Cookie', clientCookie)
      .expect(200);
    expect(defaultResponse.body.map((booking: { id: string }) => booking.id)).toEqual([
      upcomingFirst.id,
      upcomingOngoing.id,
      upcomingSecond.id,
    ]);
    expect(defaultResponse.body[0]).toMatchObject({
      businessName: 'Studio A',
      businessSlug: 'studio-a',
      hallName: 'Hall A1',
      timezone: 'Europe/Moscow',
      status: 'confirmed',
    });
    expect(defaultResponse.body[2]).toMatchObject({
      businessName: 'Studio B',
      businessSlug: 'studio-b',
      hallName: 'Hall B1',
      timezone: 'Asia/Yekaterinburg',
    });

    const upcomingResponse = await request(app.getHttpServer())
      .get('/api/me/bookings?filter=upcoming')
      .set('Cookie', clientCookie)
      .expect(200);
    expect(upcomingResponse.body).toHaveLength(3);

    const pastResponse = await request(app.getHttpServer())
      .get('/api/me/bookings?filter=past')
      .set('Cookie', clientCookie)
      .expect(200);
    expect(pastResponse.body.map((booking: { id: string }) => booking.id)).toEqual([
      pastConfirmed.id,
      pastCompleted.id,
    ]);

    const cancelledResponse = await request(app.getHttpServer())
      .get('/api/me/bookings?filter=cancelled')
      .set('Cookie', clientCookie)
      .expect(200);
    expect(cancelledResponse.body.map((booking: { id: string }) => booking.id)).toEqual([
      cancelledFuture.id,
      cancelledPast.id,
    ]);

    const invalidFilterResponse = await request(app.getHttpServer())
      .get('/api/me/bookings?filter=all')
      .set('Cookie', clientCookie)
      .expect(400);
    expect(invalidFilterResponse.body.code).toBe('VALIDATION_FAILED');
  });

  it('loads one own booking and hides foreign bookings', async () => {
    const ownBooking = bookingsRepository.seedBooking({
      businessId: businessAId,
      hallId: hallA1Id,
      clientUserId,
      clientName: 'Анна',
      startsAt: minutesFromNow(120),
      endsAt: minutesFromNow(180),
    });
    const foreignBooking = bookingsRepository.seedBooking({
      businessId: businessAId,
      hallId: hallA1Id,
      clientUserId: otherClientUserId,
      clientName: 'Чужой клиент',
      startsAt: minutesFromNow(120),
      endsAt: minutesFromNow(180),
    });

    await request(app.getHttpServer()).get(`/api/me/bookings/${ownBooking.id}`).expect(401);

    const ownResponse = await request(app.getHttpServer())
      .get(`/api/me/bookings/${ownBooking.id}`)
      .set('Cookie', clientCookie)
      .expect(200);
    expect(ownResponse.body).toMatchObject({
      id: ownBooking.id,
      businessName: 'Studio A',
      hallName: 'Hall A1',
      timezone: 'Europe/Moscow',
    });

    const foreignResponse = await request(app.getHttpServer())
      .get(`/api/me/bookings/${foreignBooking.id}`)
      .set('Cookie', clientCookie)
      .expect(404);
    expect(foreignResponse.body.code).toBe('BOOKING_NOT_FOUND');

    const malformedResponse = await request(app.getHttpServer())
      .get('/api/me/bookings/not-a-uuid')
      .set('Cookie', clientCookie)
      .expect(404);
    expect(malformedResponse.body.code).toBe('BOOKING_NOT_FOUND');
  });

  it('cancels an own booking before start, frees the slot and rejects invalid cancellations', async () => {
    const createResponse = await request(app.getHttpServer())
      .post('/api/public/businesses/studio-a/bookings')
      .set('Cookie', clientCookie)
      .send({ hallId: hallA1Id, ...wednesday10To11, clientName: 'Анна' })
      .expect(201);
    const bookingId = createResponse.body.id as string;

    const cancelResponse = await request(app.getHttpServer())
      .post(`/api/me/bookings/${bookingId}/cancel`)
      .set('Cookie', clientCookie)
      .send({ reason: 'Планы изменились' })
      .expect(200);
    expect(cancelResponse.body).toMatchObject({
      id: bookingId,
      status: 'cancelled',
      version: 2,
      cancelledAt: expect.any(String),
      businessName: 'Studio A',
      hallName: 'Hall A1',
    });
    expect(bookingsRepository.events[1]).toMatchObject({
      bookingId,
      type: 'cancelled',
      actorType: 'client',
      actorUserId: clientUserId,
      payload: {
        reason: 'Планы изменились',
        status: 'cancelled',
        cancelledBy: 'client',
      },
    });

    const secondCancelResponse = await request(app.getHttpServer())
      .post(`/api/me/bookings/${bookingId}/cancel`)
      .set('Cookie', clientCookie)
      .send({})
      .expect(409);
    expect(secondCancelResponse.body.code).toBe('INVALID_STATUS_TRANSITION');

    // The slot is free again in public availability and can be booked by another client.
    const availabilityResponse = await request(app.getHttpServer())
      .get(`/api/public/businesses/studio-a/availability?${wednesdayRange}&hallId=${hallA1Id}`)
      .expect(200);
    expect(availabilityResponse.body.halls[0].intervals).toEqual([
      { from: '2027-02-03T07:00:00.000Z', to: '2027-02-03T19:00:00.000Z' },
    ]);
    const rebookResponse = await request(app.getHttpServer())
      .post('/api/public/businesses/studio-a/bookings')
      .set('Cookie', otherClientCookie)
      .send({ hallId: hallA1Id, ...wednesday10To11, clientName: 'Борис' })
      .expect(201);
    const rebookedId = rebookResponse.body.id as string;

    // A client cannot cancel somebody else's booking.
    const foreignCancelResponse = await request(app.getHttpServer())
      .post(`/api/me/bookings/${rebookedId}/cancel`)
      .set('Cookie', clientCookie)
      .send({})
      .expect(404);
    expect(foreignCancelResponse.body.code).toBe('BOOKING_NOT_FOUND');

    // Started and completed bookings cannot be cancelled by the client.
    const startedBooking = bookingsRepository.seedBooking({
      businessId: businessAId,
      hallId: hallA1Id,
      clientUserId,
      clientName: 'Анна',
      startsAt: minutesFromNow(-60),
      endsAt: minutesFromNow(30),
    });
    const startedCancelResponse = await request(app.getHttpServer())
      .post(`/api/me/bookings/${startedBooking.id}/cancel`)
      .set('Cookie', clientCookie)
      .send({})
      .expect(409);
    expect(startedCancelResponse.body.code).toBe('INVALID_STATUS_TRANSITION');

    const completedBooking = bookingsRepository.seedBooking({
      businessId: businessAId,
      hallId: hallA1Id,
      clientUserId,
      clientName: 'Анна',
      status: 'completed',
      startsAt: minutesFromNow(60),
      endsAt: minutesFromNow(120),
    });
    const completedCancelResponse = await request(app.getHttpServer())
      .post(`/api/me/bookings/${completedBooking.id}/cancel`)
      .set('Cookie', clientCookie)
      .send({})
      .expect(409);
    expect(completedCancelResponse.body.code).toBe('INVALID_STATUS_TRANSITION');
  });

  it('applies a promo code to a public booking, decrements the limit on cancel and allows reuse', async () => {
    const demoPromo = promoCodesRepository.seedPromoCode({
      businessId: businessAId,
      code: 'DEMO10',
      discountType: 'percent',
      discountValue: 10,
      maxUses: 1,
    });

    const createdResponse = await request(app.getHttpServer())
      .post('/api/public/businesses/studio-a/bookings')
      .set('Cookie', clientCookie)
      .send({
        hallId: hallA1Id,
        ...wednesday10To11,
        clientName: 'Анна',
        promoCode: 'demo10',
      })
      .expect(201);
    expect(createdResponse.body).toMatchObject({
      clientUserId,
      source: 'public',
      baseAmount: 150_000,
      discountAmount: 15_000,
      totalAmount: 135_000,
      promoCodeId: demoPromo.id,
    });
    expect(demoPromo.usedCount).toBe(1);
    expect(bookingsRepository.redemptions).toHaveLength(1);
    expect(bookingsRepository.redemptions[0]).toMatchObject({
      promoCodeId: demoPromo.id,
      bookingId: createdResponse.body.id,
      clientUserId,
      discountAmount: 15_000,
      releasedAt: null,
    });
    expect(bookingsRepository.events[0]).toMatchObject({
      payload: {
        promoCode: 'DEMO10',
        promoCodeId: demoPromo.id,
        discountAmount: 15_000,
        totalAmount: 135_000,
        source: 'public',
      },
    });

    const myBookingsResponse = await request(app.getHttpServer())
      .get('/api/me/bookings?filter=upcoming')
      .set('Cookie', clientCookie)
      .expect(200);
    expect(myBookingsResponse.body[0]).toMatchObject({
      id: createdResponse.body.id,
      baseAmount: 150_000,
      discountAmount: 15_000,
      totalAmount: 135_000,
      promoCodeId: demoPromo.id,
    });

    // The limit is exhausted after the first booking.
    const limitResponse = await request(app.getHttpServer())
      .post('/api/public/businesses/studio-a/bookings')
      .set('Cookie', otherClientCookie)
      .send({
        hallId: hallA1Id,
        startsAt: '2027-02-03T08:00:00.000Z',
        endsAt: '2027-02-03T09:00:00.000Z',
        clientName: 'Борис',
        promoCode: 'DEMO10',
      })
      .expect(422);
    expect(limitResponse.body.code).toBe('PROMO_CODE_LIMIT_REACHED');
    expect(bookingsRepository.bookings).toHaveLength(1);

    // Client cancellation frees the redemption and the usage limit; another client can reuse the code.
    await request(app.getHttpServer())
      .post(`/api/me/bookings/${createdResponse.body.id}/cancel`)
      .set('Cookie', clientCookie)
      .send({ reason: 'Не смогу прийти' })
      .expect(200);
    expect(demoPromo.usedCount).toBe(0);
    expect(bookingsRepository.redemptions[0]?.releasedAt).toBeInstanceOf(Date);

    const reusedResponse = await request(app.getHttpServer())
      .post('/api/public/businesses/studio-a/bookings')
      .set('Cookie', otherClientCookie)
      .send({
        hallId: hallA1Id,
        startsAt: '2027-02-03T08:00:00.000Z',
        endsAt: '2027-02-03T09:00:00.000Z',
        clientName: 'Борис',
        promoCode: 'DEMO10',
      })
      .expect(201);
    expect(reusedResponse.body).toMatchObject({
      clientUserId: otherClientUserId,
      baseAmount: 150_000,
      discountAmount: 15_000,
      totalAmount: 135_000,
      promoCodeId: demoPromo.id,
    });
    expect(demoPromo.usedCount).toBe(1);
    expect(bookingsRepository.redemptions).toHaveLength(2);
    expect(bookingsRepository.redemptions[1]).toMatchObject({
      bookingId: reusedResponse.body.id,
      clientUserId: otherClientUserId,
      releasedAt: null,
    });
  });

  it('rejects an inapplicable promo code on public booking without creating a booking', async () => {
    const publicBookingBody = {
      hallId: hallA1Id,
      ...wednesday10To11,
      clientName: 'Анна',
    };

    const unknownResponse = await request(app.getHttpServer())
      .post('/api/public/businesses/studio-a/bookings')
      .set('Cookie', clientCookie)
      .send({ ...publicBookingBody, promoCode: 'UNKNOWN' })
      .expect(422);
    expect(unknownResponse.body.code).toBe('PROMO_CODE_NOT_FOUND');

    promoCodesRepository.seedPromoCode({
      businessId: businessAId,
      code: 'MIN2000',
      minBookingAmount: 200_000,
    });
    const minAmountResponse = await request(app.getHttpServer())
      .post('/api/public/businesses/studio-a/bookings')
      .set('Cookie', clientCookie)
      .send({ ...publicBookingBody, promoCode: 'MIN2000' })
      .expect(422);
    expect(minAmountResponse.body.code).toBe('PROMO_CODE_MIN_AMOUNT');
    expect(bookingsRepository.bookings).toHaveLength(0);
    expect(bookingsRepository.redemptions).toHaveLength(0);
  });
});
