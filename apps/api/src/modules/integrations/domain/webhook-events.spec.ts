import { type Booking, bookingWebhookEventSchema } from '@booking/contracts';
import { describe, expect, it } from 'vitest';
import { buildBookingWebhookEvent, serializeWebhookEvent } from './webhook-events';

const booking: Booking = {
  id: '00000000-0000-4000-8000-000000000010',
  businessId: '00000000-0000-4000-8000-000000000001',
  hallId: '00000000-0000-4000-8000-000000000020',
  clientUserId: null,
  clientName: 'Анна',
  clientPhone: '+79001234567',
  createdByUserId: '00000000-0000-4000-8000-000000000002',
  startsAt: '2026-12-28T07:00:00.000Z',
  endsAt: '2026-12-28T08:00:00.000Z',
  status: 'confirmed',
  source: 'admin',
  baseAmount: 150_000,
  discountAmount: 15_000,
  totalAmount: 135_000,
  promoCodeId: '00000000-0000-4000-8000-000000000030',
  version: 1,
  cancelledAt: null,
  createdAt: '2026-12-26T12:00:00.000Z',
  updatedAt: '2026-12-26T12:00:00.000Z',
};

describe('booking webhook event envelope', () => {
  it('builds an envelope matching bookingWebhookEventSchema', () => {
    const event = buildBookingWebhookEvent({
      eventId: '00000000-0000-4000-8000-000000000100',
      type: 'booking.created',
      occurredAt: new Date('2026-12-26T12:00:00.000Z'),
      businessId: booking.businessId,
      booking,
    });
    expect(event).toEqual({
      id: '00000000-0000-4000-8000-000000000100',
      type: 'booking.created',
      occurredAt: '2026-12-26T12:00:00.000Z',
      businessId: booking.businessId,
      data: { booking },
    });
    expect(bookingWebhookEventSchema.parse(event)).toEqual(event);
  });

  it('serializes the envelope as the raw signed body', () => {
    const event = buildBookingWebhookEvent({
      eventId: '00000000-0000-4000-8000-000000000101',
      type: 'booking.cancelled',
      occurredAt: new Date('2026-12-26T12:05:00.000Z'),
      businessId: booking.businessId,
      booking: { ...booking, status: 'cancelled', cancelledAt: '2026-12-26T12:05:00.000Z' },
    });
    const rawBody = serializeWebhookEvent(event);
    expect(JSON.parse(rawBody)).toEqual(event);
    expect(rawBody).toBe(JSON.stringify(event));
  });
});
