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
import { BusinessMemberGuard } from '../auth/guards/business-member.guard';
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
import { BookingsController } from './bookings.controller';
import type {
  BookingEventInput,
  BookingRangeFilter,
  BookingRescheduleValues,
  ConfirmedBusyIntervalRow,
  CreateBookingRowInput,
  PromoRedemptionInput,
} from './bookings.repository';
import { BookingsRepository } from './bookings.repository';
import { BookingsService } from './bookings.service';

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

  addMember(businessId: string, userId: string, role: BusinessMemberRole): void {
    this.memberships.push({ businessId, userId, role });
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
    isActive?: boolean;
    sortOrder?: number;
    scheduleDays?: readonly HallScheduleDay[];
  }): HallRow {
    const now = new Date();
    const hallRow: HallRow = {
      id: randomUUID(),
      businessId: hallInput.businessId,
      name: hallInput.name,
      description: null,
      capacity: null,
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
    return this.rules
      .filter((rule) => rule.businessId === businessId && rule.hallId === hallId)
      .sort(
        (leftRule, rightRule) =>
          leftRule.durationFromMinutes - rightRule.durationFromMinutes ||
          Number(leftRule.dayOfWeek !== null) - Number(rightRule.dayOfWeek !== null) ||
          (leftRule.dayOfWeek ?? 0) - (rightRule.dayOfWeek ?? 0) ||
          leftRule.startsAtMinute - rightRule.startsAtMinute ||
          leftRule.id.localeCompare(rightRule.id),
      );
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

  connectPromoCodesRepository(promoCodesRepository: InMemoryPromoCodesRepository): void {
    this.promoCodesRepository = promoCodesRepository;
  }

  seedBooking(bookingInput: {
    businessId: string;
    hallId: string;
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
      clientUserId: null,
      clientName: bookingInput.clientName ?? 'Клиент',
      clientPhone: bookingInput.clientPhone ?? '+79001112233',
      createdByUserId: null,
      startsAt: bookingInput.startsAt,
      endsAt: bookingInput.endsAt,
      status: bookingInput.status ?? 'confirmed',
      source: bookingInput.source ?? 'admin',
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
    return this.bookings
      .filter(
        (booking) =>
          booking.businessId === businessId &&
          booking.startsAt.getTime() < rangeFilter.to.getTime() &&
          booking.endsAt.getTime() > rangeFilter.from.getTime() &&
          (rangeFilter.hallId === undefined || booking.hallId === rangeFilter.hallId),
      )
      .sort(
        (leftBooking, rightBooking) =>
          leftBooking.startsAt.getTime() - rightBooking.startsAt.getTime() ||
          leftBooking.createdAt.getTime() - rightBooking.createdAt.getTime() ||
          leftBooking.id.localeCompare(rightBooking.id),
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

  async rescheduleWithEvent(
    businessId: string,
    bookingId: string,
    rescheduleValues: BookingRescheduleValues,
    eventInput: BookingEventInput,
  ): Promise<BookingRow | undefined> {
    const bookingIndex = this.bookings.findIndex(
      (booking) => booking.businessId === businessId && booking.id === bookingId,
    );
    const existingBooking = this.bookings[bookingIndex];
    if (existingBooking === undefined) {
      return undefined;
    }
    const now = new Date();
    const updatedBooking: BookingRow = {
      ...existingBooking,
      startsAt: rescheduleValues.startsAt,
      endsAt: rescheduleValues.endsAt,
      baseAmount: rescheduleValues.baseAmount,
      discountAmount: rescheduleValues.discountAmount,
      totalAmount: rescheduleValues.totalAmount,
      version: existingBooking.version + 1,
      updatedAt: now,
    };
    this.bookings[bookingIndex] = updatedBooking;
    if (updatedBooking.promoCodeId !== null) {
      const redemptionIndex = this.redemptions.findIndex(
        (redemption) => redemption.bookingId === bookingId && redemption.releasedAt === null,
      );
      const existingRedemption = this.redemptions[redemptionIndex];
      if (existingRedemption !== undefined) {
        this.redemptions[redemptionIndex] = {
          ...existingRedemption,
          discountAmount: rescheduleValues.discountAmount,
        };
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
}

describe('Bookings HTTP flow', () => {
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
  let ownerUserId: string;
  let adminUserId: string;
  let strangerUserId: string;
  let ownerCookie: string;
  let adminCookie: string;
  let strangerCookie: string;

  // Moscow is UTC+3: 10:00 MSK = 07:00Z, 22:00 MSK = 19:00Z.
  const wednesday10To11 = {
    startsAt: '2026-12-30T07:00:00.000Z',
    endsAt: '2026-12-30T08:00:00.000Z',
  };
  const tuesday10To11 = {
    startsAt: '2026-12-29T07:00:00.000Z',
    endsAt: '2026-12-29T08:00:00.000Z',
  };

  beforeAll(async () => {
    businessesRepository = new InMemoryBusinessesRepository();
    hallsRepository = new InMemoryHallsRepository();
    pricingRulesRepository = new InMemoryPricingRulesRepository();
    bookingsRepository = new InMemoryBookingsRepository();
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
      controllers: [BookingsController],
      providers: [
        BookingsService,
        PricingService,
        PromoCodesService,
        HallsService,
        BusinessMemberGuard,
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

    ownerUserId = randomUUID();
    adminUserId = randomUUID();
    strangerUserId = randomUUID();

    const businessA = businessesRepository.addBusiness({
      name: 'Studio A',
      slug: 'studio-a',
      ownerUserId,
    });
    businessAId = businessA.id;
    businessesRepository.addMember(businessAId, adminUserId, 'admin');
    const businessB = businessesRepository.addBusiness({
      name: 'Studio B',
      slug: 'studio-b',
      timezone: 'Asia/Yekaterinburg',
      ownerUserId: strangerUserId,
    });
    businessBId = businessB.id;

    const hallA1 = hallsRepository.seedHall({ businessId: businessAId, name: 'Hall A1' });
    hallA1Id = hallA1.id;
    const sundayOffDays = createDefaultHallSchedule().days.map((scheduleDay) =>
      scheduleDay.dayOfWeek === 7 ? { ...scheduleDay, isWorking: false } : scheduleDay,
    );
    const hallA2 = hallsRepository.seedHall({
      businessId: businessAId,
      name: 'Hall A2',
      isActive: false,
      sortOrder: 1,
      scheduleDays: sundayOffDays,
    });
    hallA2Id = hallA2.id;
    const hallB1 = hallsRepository.seedHall({ businessId: businessBId, name: 'Hall B1' });
    hallB1Id = hallB1.id;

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
      hallId: hallA1Id,
      dayOfWeek: 2,
      startsAtMinute: 600,
      endsAtMinute: 720,
      pricePerHour: 200_000,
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

    ownerCookie = await signIn(ownerUserId);
    adminCookie = await signIn(adminUserId);
    strangerCookie = await signIn(strangerUserId);
  });

  afterAll(async () => {
    await app.close();
  });

  async function signIn(userId: string): Promise<string> {
    const sessionToken = await sessionService.issueSessionToken({
      id: userId,
      phone: '+79000000001',
      name: null,
    });
    return `session=${sessionToken}`;
  }

  function bookingsPath(businessId: string = businessAId): string {
    return `/api/businesses/${businessId}/bookings`;
  }

  function createBooking(
    bookingInput: {
      startsAt: string;
      endsAt: string;
      hallId?: string;
      clientName?: string;
      clientPhone?: string;
      promoCode?: string;
    },
    cookie: string = ownerCookie,
    businessId: string = businessAId,
  ) {
    return request(app.getHttpServer())
      .post(bookingsPath(businessId))
      .set('Cookie', cookie)
      .send({
        hallId: bookingInput.hallId ?? hallA1Id,
        startsAt: bookingInput.startsAt,
        endsAt: bookingInput.endsAt,
        clientName: bookingInput.clientName ?? '  Иван Петров  ',
        clientPhone: bookingInput.clientPhone ?? '+79001112233',
        promoCode: bookingInput.promoCode,
      });
  }

  it('requires a session and tenant membership', async () => {
    await request(app.getHttpServer())
      .get(`${bookingsPath()}?from=${wednesday10To11.startsAt}&to=${wednesday10To11.endsAt}`)
      .expect(401);

    await request(app.getHttpServer())
      .get(`${bookingsPath()}?from=${wednesday10To11.startsAt}&to=${wednesday10To11.endsAt}`)
      .set('Cookie', strangerCookie)
      .expect(404)
      .expect((strangerResponse) => {
        expect(strangerResponse.body.code).toBe('BUSINESS_NOT_FOUND');
      });

    await request(app.getHttpServer())
      .patch(`${bookingsPath()}/not-a-uuid`)
      .set('Cookie', ownerCookie)
      .send(wednesday10To11)
      .expect(404)
      .expect((malformedResponse) => {
        expect(malformedResponse.body.code).toBe('BOOKING_NOT_FOUND');
      });

    await request(app.getHttpServer())
      .patch(`${bookingsPath()}/${randomUUID()}`)
      .set('Cookie', ownerCookie)
      .send(wednesday10To11)
      .expect(404)
      .expect((missingResponse) => {
        expect(missingResponse.body.code).toBe('BOOKING_NOT_FOUND');
      });
  });

  it('creates a confirmed admin booking with the quote price and a created event', async () => {
    const createResponse = await createBooking(wednesday10To11).expect(201);

    expect(createResponse.body).toEqual({
      id: expect.any(String),
      businessId: businessAId,
      hallId: hallA1Id,
      clientUserId: null,
      clientName: 'Иван Петров',
      clientPhone: '+79001112233',
      createdByUserId: ownerUserId,
      startsAt: wednesday10To11.startsAt,
      endsAt: wednesday10To11.endsAt,
      status: 'confirmed',
      source: 'admin',
      baseAmount: 150_000,
      discountAmount: 0,
      totalAmount: 150_000,
      promoCodeId: null,
      version: 1,
      cancelledAt: null,
      createdAt: expect.any(String),
      updatedAt: expect.any(String),
    });
    expect(bookingsRepository.events).toHaveLength(1);
    expect(bookingsRepository.events[0]).toMatchObject({
      type: 'created',
      actorType: 'admin',
      actorUserId: ownerUserId,
      payload: {
        hallId: hallA1Id,
        totalAmount: 150_000,
        source: 'admin',
      },
    });

    const invalidBody = await request(app.getHttpServer())
      .post(bookingsPath())
      .set('Cookie', ownerCookie)
      .send({
        hallId: hallA1Id,
        startsAt: wednesday10To11.startsAt,
        endsAt: wednesday10To11.endsAt,
        clientName: '   ',
        clientPhone: '+7 (900) 111-22-33',
      })
      .expect(400);
    expect(invalidBody.body.code).toBe('VALIDATION_FAILED');
    expect(invalidBody.body.details.map((issue: { path: string }) => issue.path)).toEqual(
      expect.arrayContaining(['clientName', 'clientPhone']),
    );
  });

  it('links an admin booking to an existing user with the same client phone', async () => {
    const existingUser = usersRepository.seedUser('+79001112233');
    const linkedResponse = await createBooking(wednesday10To11).expect(201);
    expect(linkedResponse.body.clientUserId).toBe(existingUser.id);
    expect(bookingsRepository.events[0]).toMatchObject({
      payload: { clientUserId: existingUser.id },
    });

    const unlinkedResponse = await createBooking({
      startsAt: '2026-12-30T08:00:00.000Z',
      endsAt: '2026-12-30T09:00:00.000Z',
      clientPhone: '+79009990000',
    }).expect(201);
    expect(unlinkedResponse.body.clientUserId).toBeNull();
  });

  it('validates booking duration, working hours, range and pricing coverage', async () => {
    const shortBooking = await createBooking({
      startsAt: '2026-12-30T07:00:00.000Z',
      endsAt: '2026-12-30T07:20:00.000Z',
    }).expect(422);
    expect(shortBooking.body.code).toBe('BOOKING_DURATION_OUT_OF_RANGE');

    // Monday 09:00–10:00 Moscow time is before the hall opens.
    const earlyBooking = await createBooking({
      startsAt: '2026-12-28T06:00:00.000Z',
      endsAt: '2026-12-28T07:00:00.000Z',
    }).expect(422);
    expect(earlyBooking.body.code).toBe('BOOKING_OUTSIDE_WORKING_HOURS');

    const nonWholeMinuteBooking = await createBooking({
      startsAt: '2026-12-30T07:00:30.000Z',
      endsAt: '2026-12-30T08:00:30.000Z',
    }).expect(422);
    expect(nonWholeMinuteBooking.body.code).toBe('INVALID_TIME_RANGE');

    const equalRangeBooking = await createBooking({
      startsAt: wednesday10To11.startsAt,
      endsAt: wednesday10To11.startsAt,
    }).expect(400);
    expect(equalRangeBooking.body.code).toBe('VALIDATION_FAILED');

    // Narrow the fallback rule so 10:00–11:00 is not covered by any pricing rule.
    const fallbackRule = pricingRulesRepository.rules.find(
      (rule) => rule.hallId === hallA1Id && rule.isFallback,
    );
    if (fallbackRule === undefined) {
      throw new Error('Fallback rule was not seeded');
    }
    fallbackRule.startsAtMinute = 660;
    fallbackRule.endsAtMinute = 1260;
    const uncoveredBooking = await createBooking(wednesday10To11).expect(422);
    expect(uncoveredBooking.body.code).toBe('PRICING_RULE_MISSING');
    expect(bookingsRepository.bookings).toHaveLength(0);
    expect(bookingsRepository.events).toHaveLength(0);
  });

  it('rejects overlaps, allows touching boundaries and frees the slot after cancellation', async () => {
    const firstBooking = await createBooking(wednesday10To11).expect(201);
    const firstBookingId = firstBooking.body.id as string;

    const overlapResponse = await createBooking({
      startsAt: '2026-12-30T07:30:00.000Z',
      endsAt: '2026-12-30T08:30:00.000Z',
    }).expect(409);
    expect(overlapResponse.body.code).toBe('BOOKING_SLOT_TAKEN');
    expect(overlapResponse.body.details.conflictingBookingId).toBe(firstBookingId);

    // Touching boundary: 11:00–12:00 starts exactly when the first booking ends.
    await createBooking({
      startsAt: '2026-12-30T08:00:00.000Z',
      endsAt: '2026-12-30T09:00:00.000Z',
    }).expect(201);

    // Another hall is independent.
    await createBooking({ ...wednesday10To11, hallId: hallA2Id }, adminCookie).expect(201);

    expect(bookingsRepository.bookings).toHaveLength(3);
    expect(bookingsRepository.events).toHaveLength(3);

    const cancelResponse = await request(app.getHttpServer())
      .post(`${bookingsPath()}/${firstBookingId}/cancel`)
      .set('Cookie', adminCookie)
      .send({ reason: 'Клиент попросил перенести' })
      .expect(200);
    expect(cancelResponse.body).toMatchObject({
      id: firstBookingId,
      status: 'cancelled',
      version: 2,
      cancelledAt: expect.any(String),
    });
    expect(bookingsRepository.events[3]).toMatchObject({
      bookingId: firstBookingId,
      type: 'cancelled',
      actorType: 'admin',
      actorUserId: adminUserId,
      payload: { reason: 'Клиент попросил перенести', status: 'cancelled' },
    });

    // The freed slot can be booked again.
    await createBooking(wednesday10To11).expect(201);

    const secondCancel = await request(app.getHttpServer())
      .post(`${bookingsPath()}/${firstBookingId}/cancel`)
      .set('Cookie', adminCookie)
      .send({})
      .expect(409);
    expect(secondCancel.body.code).toBe('INVALID_STATUS_TRANSITION');
  });

  it('reschedules a booking with price recalculation and keeps its own slot free', async () => {
    const createdBooking = await createBooking(wednesday10To11).expect(201);
    const bookingId = createdBooking.body.id as string;

    // Shift by 30 minutes: overlaps its own previous slot, which is allowed.
    const shiftedResponse = await request(app.getHttpServer())
      .patch(`${bookingsPath()}/${bookingId}`)
      .set('Cookie', adminCookie)
      .send({ startsAt: '2026-12-30T07:30:00.000Z', endsAt: '2026-12-30T08:30:00.000Z' })
      .expect(200);
    expect(shiftedResponse.body).toMatchObject({
      startsAt: '2026-12-30T07:30:00.000Z',
      endsAt: '2026-12-30T08:30:00.000Z',
      totalAmount: 150_000,
      version: 2,
    });

    // Move to Tuesday 10:00–11:00 Moscow time: the Tuesday rule gives 2000 rub/hour.
    const repricedResponse = await request(app.getHttpServer())
      .patch(`${bookingsPath()}/${bookingId}`)
      .set('Cookie', adminCookie)
      .send(tuesday10To11)
      .expect(200);
    expect(repricedResponse.body).toMatchObject({
      startsAt: tuesday10To11.startsAt,
      endsAt: tuesday10To11.endsAt,
      baseAmount: 200_000,
      discountAmount: 0,
      totalAmount: 200_000,
      version: 3,
    });
    expect(bookingsRepository.events[2]).toMatchObject({
      bookingId,
      type: 'updated',
      actorType: 'admin',
      actorUserId: adminUserId,
      payload: {
        previousStartsAt: '2026-12-30T07:30:00.000Z',
        startsAt: tuesday10To11.startsAt,
        previousTotalAmount: 150_000,
        totalAmount: 200_000,
      },
    });

    // Another confirmed booking on Wednesday blocks a conflicting reschedule.
    const otherBooking = await createBooking({
      startsAt: '2026-12-30T09:00:00.000Z',
      endsAt: '2026-12-30T10:00:00.000Z',
    }).expect(201);
    const conflictResponse = await request(app.getHttpServer())
      .patch(`${bookingsPath()}/${bookingId}`)
      .set('Cookie', adminCookie)
      .send({ startsAt: '2026-12-30T09:30:00.000Z', endsAt: '2026-12-30T10:30:00.000Z' })
      .expect(409);
    expect(conflictResponse.body.code).toBe('BOOKING_SLOT_TAKEN');
    expect(conflictResponse.body.details.conflictingBookingId).toBe(otherBooking.body.id);

    // Rescheduling checks duration and working hours as well.
    const shortReschedule = await request(app.getHttpServer())
      .patch(`${bookingsPath()}/${bookingId}`)
      .set('Cookie', adminCookie)
      .send({ startsAt: '2026-12-29T07:00:00.000Z', endsAt: '2026-12-29T07:20:00.000Z' })
      .expect(422);
    expect(shortReschedule.body.code).toBe('BOOKING_DURATION_OUT_OF_RANGE');
    const earlyReschedule = await request(app.getHttpServer())
      .patch(`${bookingsPath()}/${bookingId}`)
      .set('Cookie', adminCookie)
      .send({ startsAt: '2026-12-29T06:00:00.000Z', endsAt: '2026-12-29T07:00:00.000Z' })
      .expect(422);
    expect(earlyReschedule.body.code).toBe('BOOKING_OUTSIDE_WORKING_HOURS');

    // Cancelled bookings cannot be rescheduled.
    await request(app.getHttpServer())
      .post(`${bookingsPath()}/${bookingId}/cancel`)
      .set('Cookie', adminCookie)
      .send({})
      .expect(200);
    const cancelledReschedule = await request(app.getHttpServer())
      .patch(`${bookingsPath()}/${bookingId}`)
      .set('Cookie', adminCookie)
      .send(wednesday10To11)
      .expect(409);
    expect(cancelledReschedule.body.code).toBe('INVALID_STATUS_TRANSITION');

    // Foreign booking ids are hidden behind BOOKING_NOT_FOUND.
    const foreignBooking = bookingsRepository.seedBooking({
      businessId: businessBId,
      hallId: hallB1Id,
      startsAt: new Date('2026-12-30T07:00:00.000Z'),
      endsAt: new Date('2026-12-30T08:00:00.000Z'),
    });
    const foreignReschedule = await request(app.getHttpServer())
      .patch(`${bookingsPath()}/${foreignBooking.id}`)
      .set('Cookie', ownerCookie)
      .send(wednesday10To11)
      .expect(404);
    expect(foreignReschedule.body.code).toBe('BOOKING_NOT_FOUND');
  });

  it('lists bookings of the range with all statuses and optional hall filter', async () => {
    const firstBooking = await createBooking(wednesday10To11).expect(201);
    await createBooking({
      startsAt: '2026-12-30T09:00:00.000Z',
      endsAt: '2026-12-30T10:00:00.000Z',
    }).expect(201);
    await createBooking({ ...wednesday10To11, hallId: hallA2Id }).expect(201);
    await createBooking({
      startsAt: '2026-12-31T07:00:00.000Z',
      endsAt: '2026-12-31T08:00:00.000Z',
    }).expect(201);
    await request(app.getHttpServer())
      .post(`${bookingsPath()}/${firstBooking.body.id}/cancel`)
      .set('Cookie', ownerCookie)
      .send({})
      .expect(200);

    const dayRange = 'from=2026-12-29T21:00:00.000Z&to=2026-12-30T21:00:00.000Z'; // Wednesday 00:00–24:00 Moscow time
    const listResponse = await request(app.getHttpServer())
      .get(`${bookingsPath()}?${dayRange}`)
      .set('Cookie', adminCookie)
      .expect(200);
    expect(listResponse.body).toHaveLength(3);
    expect(
      listResponse.body.every((booking: { status: string }) => booking.status !== undefined),
    ).toBe(true);
    expect(
      listResponse.body.map((booking: { status: string; hallId: string }) => [
        booking.status,
        booking.hallId,
      ]),
    ).toEqual([
      ['cancelled', hallA1Id],
      ['confirmed', hallA2Id],
      ['confirmed', hallA1Id],
    ]);

    const filteredResponse = await request(app.getHttpServer())
      .get(`${bookingsPath()}?${dayRange}&hallId=${hallA2Id}`)
      .set('Cookie', adminCookie)
      .expect(200);
    expect(filteredResponse.body).toHaveLength(1);
    expect(filteredResponse.body[0].hallId).toBe(hallA2Id);

    // Straddling booking: 10:00–11:00 Moscow time intersects a query starting at 10:30.
    const straddlingResponse = await request(app.getHttpServer())
      .get(
        `${bookingsPath()}?from=2026-12-30T07:30:00.000Z&to=2026-12-30T08:30:00.000Z&hallId=${hallA1Id}`,
      )
      .set('Cookie', ownerCookie)
      .expect(200);
    expect(
      straddlingResponse.body.map((booking: { startsAt: string }) => booking.startsAt),
    ).toEqual(['2026-12-30T07:00:00.000Z']);

    const invalidRange = await request(app.getHttpServer())
      .get(`${bookingsPath()}?from=${wednesday10To11.endsAt}&to=${wednesday10To11.startsAt}`)
      .set('Cookie', ownerCookie)
      .expect(400);
    expect(invalidRange.body.code).toBe('VALIDATION_FAILED');

    const foreignHallFilter = await request(app.getHttpServer())
      .get(`${bookingsPath()}?${dayRange}&hallId=${hallB1Id}`)
      .set('Cookie', ownerCookie)
      .expect(404);
    expect(foreignHallFilter.body.code).toBe('HALL_NOT_FOUND');
  });

  it('serves availability based on schedules and confirmed bookings', async () => {
    const wednesdayRange = 'from=2026-12-29T21:00:00.000Z&to=2026-12-30T21:00:00.000Z'; // Wednesday 00:00–24:00 Moscow time

    const initialAvailability = await request(app.getHttpServer())
      .get(`/api/businesses/${businessAId}/availability?${wednesdayRange}`)
      .set('Cookie', adminCookie)
      .expect(200);
    // Only the active hall is returned when hallId is omitted.
    expect(initialAvailability.body).toEqual({
      from: '2026-12-29T21:00:00.000Z',
      to: '2026-12-30T21:00:00.000Z',
      halls: [
        {
          hallId: hallA1Id,
          hallName: 'Hall A1',
          intervals: [{ from: '2026-12-30T07:00:00.000Z', to: '2026-12-30T19:00:00.000Z' }],
        },
      ],
    });

    const firstBooking = await createBooking({
      startsAt: '2026-12-30T08:00:00.000Z',
      endsAt: '2026-12-30T09:00:00.000Z',
    }).expect(201); // 11:00–12:00 Moscow time
    await createBooking({
      startsAt: '2026-12-30T09:00:00.000Z',
      endsAt: '2026-12-30T10:00:00.000Z',
    }).expect(201); // 12:00–13:00 Moscow time (back-to-back)

    const bookedAvailability = await request(app.getHttpServer())
      .get(`/api/businesses/${businessAId}/availability?${wednesdayRange}`)
      .set('Cookie', adminCookie)
      .expect(200);
    expect(bookedAvailability.body.halls[0].intervals).toEqual([
      { from: '2026-12-30T07:00:00.000Z', to: '2026-12-30T08:00:00.000Z' },
      { from: '2026-12-30T10:00:00.000Z', to: '2026-12-30T19:00:00.000Z' },
    ]);

    // Cancelling the first booking frees 11:00–12:00 immediately.
    await request(app.getHttpServer())
      .post(`${bookingsPath()}/${firstBooking.body.id}/cancel`)
      .set('Cookie', adminCookie)
      .send({})
      .expect(200);
    const freedAvailability = await request(app.getHttpServer())
      .get(`/api/businesses/${businessAId}/availability?${wednesdayRange}`)
      .set('Cookie', adminCookie)
      .expect(200);
    expect(freedAvailability.body.halls[0].intervals).toEqual([
      { from: '2026-12-30T07:00:00.000Z', to: '2026-12-30T09:00:00.000Z' },
      { from: '2026-12-30T10:00:00.000Z', to: '2026-12-30T19:00:00.000Z' },
    ]);

    // An explicitly requested inactive hall is returned, including its closed Sunday.
    const sundayRange = 'from=2026-12-26T21:00:00.000Z&to=2026-12-27T21:00:00.000Z'; // Sunday 00:00–24:00 Moscow time
    const inactiveHallAvailability = await request(app.getHttpServer())
      .get(`/api/businesses/${businessAId}/availability?${sundayRange}&hallId=${hallA2Id}`)
      .set('Cookie', ownerCookie)
      .expect(200);
    expect(inactiveHallAvailability.body.halls).toEqual([
      { hallId: hallA2Id, hallName: 'Hall A2', intervals: [] },
    ]);

    const foreignHallAvailability = await request(app.getHttpServer())
      .get(`/api/businesses/${businessAId}/availability?${wednesdayRange}&hallId=${hallB1Id}`)
      .set('Cookie', ownerCookie)
      .expect(404);
    expect(foreignHallAvailability.body.code).toBe('HALL_NOT_FOUND');

    const invalidRangeAvailability = await request(app.getHttpServer())
      .get(
        `/api/businesses/${businessAId}/availability?from=2026-12-30T07:00:00.000Z&to=2026-12-30T07:00:00.000Z`,
      )
      .set('Cookie', ownerCookie)
      .expect(400);
    expect(invalidRangeAvailability.body.code).toBe('VALIDATION_FAILED');

    const tooLongRangeAvailability = await request(app.getHttpServer())
      .get(
        `/api/businesses/${businessAId}/availability?from=2026-01-01T00:00:00.000Z&to=2028-01-01T00:00:00.000Z`,
      )
      .set('Cookie', ownerCookie)
      .expect(422);
    expect(tooLongRangeAvailability.body.code).toBe('INVALID_TIME_RANGE');
  });

  it('applies an admin promo code, redeems the limit atomically and returns it on cancellation', async () => {
    const demoPromo = promoCodesRepository.seedPromoCode({
      businessId: businessAId,
      code: 'DEMO10',
      discountType: 'percent',
      discountValue: 10,
      maxUses: 1,
    });

    // Lower-case with spaces is normalized to DEMO10 by the contract.
    const createdResponse = await createBooking({
      ...wednesday10To11,
      promoCode: ' demo10 ',
    }).expect(201);
    expect(createdResponse.body).toMatchObject({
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
      discountAmount: 15_000,
      clientUserId: null,
      releasedAt: null,
    });
    expect(bookingsRepository.events[0]).toMatchObject({
      payload: {
        promoCode: 'DEMO10',
        promoCodeId: demoPromo.id,
        discountAmount: 15_000,
        totalAmount: 135_000,
      },
    });

    // The single allowed use is exhausted: another booking with the same code is rejected.
    const limitResponse = await createBooking({
      startsAt: '2026-12-30T08:00:00.000Z',
      endsAt: '2026-12-30T09:00:00.000Z',
      promoCode: 'DEMO10',
    }).expect(422);
    expect(limitResponse.body.code).toBe('PROMO_CODE_LIMIT_REACHED');
    expect(bookingsRepository.bookings).toHaveLength(1);
    expect(demoPromo.usedCount).toBe(1);

    // Cancellation releases the redemption and returns the usage limit.
    await request(app.getHttpServer())
      .post(`${bookingsPath()}/${createdResponse.body.id}/cancel`)
      .set('Cookie', ownerCookie)
      .send({})
      .expect(200);
    expect(demoPromo.usedCount).toBe(0);
    expect(bookingsRepository.redemptions[0]?.releasedAt).toBeInstanceOf(Date);

    const reusedResponse = await createBooking({
      startsAt: '2026-12-30T08:00:00.000Z',
      endsAt: '2026-12-30T09:00:00.000Z',
      promoCode: 'DEMO10',
    }).expect(201);
    expect(reusedResponse.body).toMatchObject({
      baseAmount: 150_000,
      discountAmount: 15_000,
      totalAmount: 135_000,
      promoCodeId: demoPromo.id,
    });
    expect(demoPromo.usedCount).toBe(1);
    expect(bookingsRepository.redemptions).toHaveLength(2);
    expect(bookingsRepository.redemptions[1]).toMatchObject({
      bookingId: reusedResponse.body.id,
      releasedAt: null,
    });
  });

  it('applies a fixed promo code, links the redemption to the client user and rejects inapplicable codes', async () => {
    const existingUser = usersRepository.seedUser('+79001112233');
    const fixedPromo = promoCodesRepository.seedPromoCode({
      businessId: businessAId,
      code: 'FIXED300',
      discountType: 'fixed',
      discountValue: 30_000,
    });

    const fixedResponse = await createBooking({
      ...wednesday10To11,
      promoCode: 'fixed300',
    }).expect(201);
    expect(fixedResponse.body).toMatchObject({
      baseAmount: 150_000,
      discountAmount: 30_000,
      totalAmount: 120_000,
      promoCodeId: fixedPromo.id,
    });
    expect(bookingsRepository.redemptions[0]).toMatchObject({
      promoCodeId: fixedPromo.id,
      discountAmount: 30_000,
      clientUserId: existingUser.id,
    });

    const nextSlot = {
      startsAt: '2026-12-30T08:00:00.000Z',
      endsAt: '2026-12-30T09:00:00.000Z',
    };
    const unknownResponse = await createBooking({ ...nextSlot, promoCode: 'NOPE' }).expect(422);
    expect(unknownResponse.body.code).toBe('PROMO_CODE_NOT_FOUND');
    expect(unknownResponse.body.details).toMatchObject({ promoCode: 'NOPE' });

    promoCodesRepository.seedPromoCode({
      businessId: businessAId,
      code: 'OFF',
      isActive: false,
    });
    const inactiveResponse = await createBooking({ ...nextSlot, promoCode: 'OFF' }).expect(422);
    expect(inactiveResponse.body.code).toBe('PROMO_CODE_INACTIVE');

    promoCodesRepository.seedPromoCode({
      businessId: businessAId,
      code: 'SOON',
      validFrom: new Date(Date.now() + 3_600_000),
    });
    const notStartedResponse = await createBooking({ ...nextSlot, promoCode: 'SOON' }).expect(422);
    expect(notStartedResponse.body.code).toBe('PROMO_CODE_INACTIVE');
    expect(notStartedResponse.body.details).toMatchObject({ reason: 'not_started' });

    promoCodesRepository.seedPromoCode({
      businessId: businessAId,
      code: 'OLD',
      validTo: new Date(Date.now() - 3_600_000),
    });
    const expiredResponse = await createBooking({ ...nextSlot, promoCode: 'OLD' }).expect(422);
    expect(expiredResponse.body.code).toBe('PROMO_CODE_EXPIRED');

    promoCodesRepository.seedPromoCode({
      businessId: businessAId,
      code: 'MIN2000',
      minBookingAmount: 200_000,
    });
    const minAmountResponse = await createBooking({ ...nextSlot, promoCode: 'MIN2000' }).expect(
      422,
    );
    expect(minAmountResponse.body.code).toBe('PROMO_CODE_MIN_AMOUNT');
    expect(minAmountResponse.body.details).toMatchObject({ minBookingAmount: 200_000 });

    // Only the fixed-promo booking has been saved.
    expect(bookingsRepository.bookings).toHaveLength(1);
    expect(bookingsRepository.events).toHaveLength(1);
  });

  it('recalculates the locked promo code on reschedule and previews it via the reschedule quote', async () => {
    const lockPromo = promoCodesRepository.seedPromoCode({
      businessId: businessAId,
      code: 'LOCK10',
      discountType: 'percent',
      discountValue: 10,
      maxUses: 1,
    });
    const createdResponse = await createBooking({
      ...wednesday10To11,
      promoCode: 'LOCK10',
    }).expect(201);
    const bookingId = createdResponse.body.id as string;
    expect(createdResponse.body).toMatchObject({
      baseAmount: 150_000,
      discountAmount: 15_000,
      totalAmount: 135_000,
    });

    const previewResponse = await request(app.getHttpServer())
      .post(`${bookingsPath()}/${bookingId}/quote`)
      .set('Cookie', adminCookie)
      .send(tuesday10To11)
      .expect(200);
    expect(previewResponse.body).toMatchObject({
      baseAmount: 200_000,
      discountAmount: 20_000,
      totalAmount: 180_000,
      totalMinutes: 60,
    });

    // The code becomes inactive, expired, exhausted and above the minimum amount: reschedule must still recalculate it.
    lockPromo.isActive = false;
    lockPromo.validTo = new Date(Date.now() - 60_000);
    lockPromo.minBookingAmount = 10_000_000;
    expect(lockPromo.usedCount).toBe(1);

    const lockedPreviewResponse = await request(app.getHttpServer())
      .post(`${bookingsPath()}/${bookingId}/quote`)
      .set('Cookie', adminCookie)
      .send(tuesday10To11)
      .expect(200);
    expect(lockedPreviewResponse.body).toMatchObject({
      baseAmount: 200_000,
      discountAmount: 20_000,
      totalAmount: 180_000,
    });

    // Tuesday has a 2000 rub/hour rule: percent 10% is recalculated from the new base.
    const rescheduledResponse = await request(app.getHttpServer())
      .patch(`${bookingsPath()}/${bookingId}`)
      .set('Cookie', adminCookie)
      .send(tuesday10To11)
      .expect(200);
    expect(rescheduledResponse.body).toMatchObject({
      baseAmount: 200_000,
      discountAmount: 20_000,
      totalAmount: 180_000,
      promoCodeId: lockPromo.id,
      version: 2,
    });
    expect(lockPromo.usedCount).toBe(1);
    expect(bookingsRepository.redemptions).toHaveLength(1);
    expect(bookingsRepository.redemptions[0]).toMatchObject({
      bookingId,
      discountAmount: 20_000,
      releasedAt: null,
    });
    expect(bookingsRepository.events[1]).toMatchObject({
      type: 'updated',
      payload: { discountAmount: 20_000, promoCodeId: lockPromo.id },
    });

    // Moving back to a 1500 rub/hour slot recalculates the same percent from the lower base.
    const secondRescheduleResponse = await request(app.getHttpServer())
      .patch(`${bookingsPath()}/${bookingId}`)
      .set('Cookie', adminCookie)
      .send({ startsAt: '2026-12-30T08:00:00.000Z', endsAt: '2026-12-30T09:00:00.000Z' })
      .expect(200);
    expect(secondRescheduleResponse.body).toMatchObject({
      baseAmount: 150_000,
      discountAmount: 15_000,
      totalAmount: 135_000,
      version: 3,
    });
    expect(bookingsRepository.redemptions[0]?.discountAmount).toBe(15_000);

    const missingQuoteResponse = await request(app.getHttpServer())
      .post(`${bookingsPath()}/${randomUUID()}/quote`)
      .set('Cookie', adminCookie)
      .send(tuesday10To11)
      .expect(404);
    expect(missingQuoteResponse.body.code).toBe('BOOKING_NOT_FOUND');

    await request(app.getHttpServer())
      .post(`${bookingsPath()}/${bookingId}/cancel`)
      .set('Cookie', adminCookie)
      .send({})
      .expect(200);
    const cancelledQuoteResponse = await request(app.getHttpServer())
      .post(`${bookingsPath()}/${bookingId}/quote`)
      .set('Cookie', adminCookie)
      .send(tuesday10To11)
      .expect(409);
    expect(cancelledQuoteResponse.body.code).toBe('INVALID_STATUS_TRANSITION');
  });
});
