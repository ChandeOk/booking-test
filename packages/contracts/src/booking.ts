import { z } from 'zod';
import {
  isoDateTimeSchema,
  minorUnitsSchema,
  phoneSchema,
  promoCodeValueSchema,
  uuidSchema,
} from './common.js';
import {
  actorTypeSchema,
  bookingEventTypeSchema,
  bookingSourceSchema,
  bookingStatusSchema,
} from './enums.js';

function validateTimeRange(
  bookingInterval: { startsAt: string; endsAt: string },
  ctx: z.RefinementCtx,
): void {
  if (new Date(bookingInterval.startsAt).getTime() >= new Date(bookingInterval.endsAt).getTime()) {
    ctx.addIssue({
      code: 'custom',
      path: ['endsAt'],
      message: 'endsAt must be after startsAt',
    });
  }
}

/**
 * Request body of `POST /api/businesses/:businessId/bookings` (admin booking).
 *
 * @remarks See {@link http://localhost:3002/docs/features/booking-rules | Booking rules}.
 */
export const createAdminBookingSchema = z
  .object({
    hallId: uuidSchema,
    startsAt: isoDateTimeSchema,
    endsAt: isoDateTimeSchema,
    clientName: z.string().trim().min(1).max(120),
    clientPhone: phoneSchema,
    promoCode: promoCodeValueSchema.optional(),
  })
  .superRefine(validateTimeRange);

/**
 * Input of `POST /api/businesses/:businessId/bookings`.
 *
 * @remarks See {@link http://localhost:3002/docs/features/booking-rules | Booking rules}.
 */
export type CreateAdminBookingInput = z.infer<typeof createAdminBookingSchema>;

/**
 * Request body of `POST /api/public/businesses/:slug/bookings` (client booking).
 *
 * @remarks The client phone is taken from the authenticated session. See {@link http://localhost:3002/docs/features/public-booking | Public booking}.
 */
export const createPublicBookingSchema = z
  .object({
    hallId: uuidSchema,
    startsAt: isoDateTimeSchema,
    endsAt: isoDateTimeSchema,
    clientName: z.string().trim().min(1).max(120),
    promoCode: promoCodeValueSchema.optional(),
  })
  .superRefine(validateTimeRange);

/**
 * Input of `POST /api/public/businesses/:slug/bookings`.
 *
 * @remarks See {@link http://localhost:3002/docs/features/public-booking | Public booking}.
 */
export type CreatePublicBookingInput = z.infer<typeof createPublicBookingSchema>;

/**
 * Request body of `PATCH /api/businesses/:businessId/bookings/:bookingId` (reschedule).
 *
 * @remarks See {@link http://localhost:3002/docs/features/booking-rules | Booking rules}.
 */
export const rescheduleBookingSchema = z
  .object({
    startsAt: isoDateTimeSchema,
    endsAt: isoDateTimeSchema,
  })
  .superRefine(validateTimeRange);

/**
 * Input of `PATCH /api/businesses/:businessId/bookings/:bookingId`.
 *
 * @remarks See {@link http://localhost:3002/docs/features/booking-rules | Booking rules}.
 */
export type RescheduleBookingInput = z.infer<typeof rescheduleBookingSchema>;

/**
 * Optional request body of `POST /api/businesses/:businessId/bookings/:bookingId/cancel` and the client cancel endpoint.
 *
 * @remarks See {@link http://localhost:3002/docs/features/booking-rules | Booking rules}.
 */
export const cancelBookingSchema = z.object({
  reason: z.string().trim().max(500).optional(),
});

/**
 * Input of booking cancel endpoints.
 *
 * @remarks See {@link http://localhost:3002/docs/features/booking-rules | Booking rules}.
 */
export type CancelBookingInput = z.infer<typeof cancelBookingSchema>;

/**
 * Client booking list filter: `upcoming` (`confirmed` and `endsAt > now`), `past` (`endsAt <= now`, not cancelled), `cancelled` (`status = cancelled`).
 *
 * @remarks See {@link http://localhost:3002/docs/features/client-account#filters | Client account}.
 */
export const myBookingsFilterSchema = z.enum(['upcoming', 'past', 'cancelled']);

/**
 * Client booking list filter.
 *
 * @remarks See {@link http://localhost:3002/docs/features/client-account#filters | Client account}.
 */
export type MyBookingsFilter = z.infer<typeof myBookingsFilterSchema>;

/**
 * Query parameters of `GET /api/me/bookings`: optional filter, defaults to `upcoming` on the server.
 *
 * @remarks See {@link http://localhost:3002/docs/features/client-account#filters | Client account}.
 */
export const myBookingsQuerySchema = z.object({
  filter: myBookingsFilterSchema.optional(),
});

/**
 * Query parameters of `GET /api/me/bookings`.
 *
 * @remarks See {@link http://localhost:3002/docs/features/client-account#filters | Client account}.
 */
export type MyBookingsQuery = z.infer<typeof myBookingsQuerySchema>;

/**
 * Booking entity.
 *
 * @remarks The interval is half-open `[startsAt, endsAt)`; only `confirmed` bookings occupy a slot. See {@link http://localhost:3002/docs/features/booking-rules | Booking rules}.
 */
export const bookingSchema = z.object({
  id: uuidSchema,
  businessId: uuidSchema,
  hallId: uuidSchema,
  clientUserId: uuidSchema.nullable(),
  clientName: z.string(),
  clientPhone: z.string(),
  createdByUserId: uuidSchema.nullable(),
  startsAt: isoDateTimeSchema,
  endsAt: isoDateTimeSchema,
  status: bookingStatusSchema,
  source: bookingSourceSchema,
  baseAmount: minorUnitsSchema,
  discountAmount: minorUnitsSchema,
  totalAmount: minorUnitsSchema,
  promoCodeId: uuidSchema.nullable(),
  version: z.number().int().positive(),
  cancelledAt: isoDateTimeSchema.nullable(),
  createdAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema,
});

/**
 * Booking entity.
 *
 * @remarks See {@link http://localhost:3002/docs/features/booking-rules | Booking rules}.
 */
export type Booking = z.infer<typeof bookingSchema>;

/**
 * Audit event recorded for every booking change.
 *
 * @remarks See {@link http://localhost:3002/docs/architecture/domain-model | Domain model}.
 */
export const bookingEventSchema = z.object({
  id: uuidSchema,
  businessId: uuidSchema,
  bookingId: uuidSchema,
  type: bookingEventTypeSchema,
  actorType: actorTypeSchema,
  actorUserId: uuidSchema.nullable(),
  payload: z.record(z.string(), z.unknown()),
  createdAt: isoDateTimeSchema,
});

/**
 * Audit event recorded for every booking change.
 *
 * @remarks See {@link http://localhost:3002/docs/architecture/domain-model | Domain model}.
 */
export type BookingEvent = z.infer<typeof bookingEventSchema>;

/**
 * Query parameters of `GET /api/businesses/:businessId/bookings`: range `[from, to)` and optional hall filter.
 *
 * @remarks See {@link http://localhost:3002/docs/features/booking-rules#api | Booking API}.
 */
export const bookingsListQuerySchema = z
  .object({
    from: isoDateTimeSchema,
    to: isoDateTimeSchema,
    hallId: uuidSchema.optional(),
  })
  .superRefine((bookingsQuery, ctx) => {
    if (new Date(bookingsQuery.from).getTime() >= new Date(bookingsQuery.to).getTime()) {
      ctx.addIssue({
        code: 'custom',
        path: ['to'],
        message: 'to must be after from',
      });
    }
  });

/**
 * Query parameters of `GET /api/businesses/:businessId/bookings`.
 *
 * @remarks See {@link http://localhost:3002/docs/features/booking-rules#api | Booking API}.
 */
export type BookingsListQuery = z.infer<typeof bookingsListQuerySchema>;

/**
 * Query parameters of the availability endpoints.
 *
 * @remarks See {@link http://localhost:3002/docs/features/booking-rules | Booking rules}.
 */
export const availabilityQuerySchema = z
  .object({
    from: isoDateTimeSchema,
    to: isoDateTimeSchema,
    hallId: uuidSchema.optional(),
  })
  .superRefine((availabilityQuery, ctx) => {
    if (new Date(availabilityQuery.from).getTime() >= new Date(availabilityQuery.to).getTime()) {
      ctx.addIssue({
        code: 'custom',
        path: ['to'],
        message: 'to must be after from',
      });
    }
  });

/**
 * Query parameters of the availability endpoints.
 *
 * @remarks See {@link http://localhost:3002/docs/features/booking-rules | Booking rules}.
 */
export type AvailabilityQuery = z.infer<typeof availabilityQuerySchema>;

/**
 * Free interval of a hall within the requested range.
 *
 * @remarks See {@link http://localhost:3002/docs/features/booking-rules | Booking rules}.
 */
export const freeIntervalSchema = z.object({
  from: isoDateTimeSchema,
  to: isoDateTimeSchema,
});

/**
 * Free interval of a hall.
 *
 * @remarks See {@link http://localhost:3002/docs/features/booking-rules | Booking rules}.
 */
export type FreeInterval = z.infer<typeof freeIntervalSchema>;

/**
 * Free intervals of one hall.
 *
 * @remarks See {@link http://localhost:3002/docs/features/booking-rules | Booking rules}.
 */
export const hallAvailabilitySchema = z.object({
  hallId: uuidSchema,
  hallName: z.string(),
  intervals: z.array(freeIntervalSchema),
});

/**
 * Free intervals of one hall.
 *
 * @remarks See {@link http://localhost:3002/docs/features/booking-rules | Booking rules}.
 */
export type HallAvailability = z.infer<typeof hallAvailabilitySchema>;

/**
 * Response body of the availability endpoints.
 *
 * @remarks See {@link http://localhost:3002/docs/features/booking-rules | Booking rules}.
 */
export const availabilityResponseSchema = z.object({
  from: isoDateTimeSchema,
  to: isoDateTimeSchema,
  halls: z.array(hallAvailabilitySchema),
});

/**
 * Response body of the availability endpoints.
 *
 * @remarks See {@link http://localhost:3002/docs/features/booking-rules | Booking rules}.
 */
export type AvailabilityResponse = z.infer<typeof availabilityResponseSchema>;

/**
 * Minimum booking duration in minutes.
 *
 * @remarks See {@link http://localhost:3002/docs/features/booking-rules | Booking rules}.
 */
export const MIN_BOOKING_DURATION_MINUTES = 30;

/**
 * Maximum booking duration per booking in minutes (24 hours).
 *
 * @remarks See {@link http://localhost:3002/docs/features/booking-rules | Booking rules}.
 */
export const MAX_BOOKING_DURATION_MINUTES = 24 * 60;

/**
 * Zod schema of a valid booking duration in minutes.
 *
 * @remarks See {@link http://localhost:3002/docs/features/booking-rules | Booking rules}.
 */
export const bookingDurationMinutesSchema = z
  .number()
  .int()
  .min(MIN_BOOKING_DURATION_MINUTES)
  .max(MAX_BOOKING_DURATION_MINUTES);

/**
 * Booking enriched with business and hall names for the client account (`/api/me/bookings`).
 *
 * @remarks Shows bookings across all businesses; `timezone` is the business timezone used to render `startsAt`/`endsAt`. See {@link http://localhost:3002/docs/features/client-account | Client account}.
 */
export const clientBookingSchema = bookingSchema.extend({
  businessName: z.string(),
  businessSlug: z.string(),
  hallName: z.string(),
  timezone: z.string(),
});

/**
 * Booking with business and hall names.
 *
 * @remarks See {@link http://localhost:3002/docs/features/client-account | Client account}.
 */
export type ClientBooking = z.infer<typeof clientBookingSchema>;
