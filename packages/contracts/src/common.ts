import { z } from 'zod';

/**
 * Russian phone number in the normalized `+7XXXXXXXXXX` format.
 *
 * @remarks Used for stored entities and API responses. See {@link http://localhost:3002/docs/architecture/domain-model | Domain model}.
 */
export const phoneSchema = z.string().regex(/^\+7\d{10}$/, 'Phone must be in +7XXXXXXXXXX format');

/**
 * Normalizes user-entered Russian phone input to the canonical `+7XXXXXXXXXX` format.
 *
 * @param rawPhone - Phone typed by a user: `+7 900 000-00-01`, `8 (900) 000-00-01`, `79000000001`, `9000000001`, etc.
 * @returns Canonical `+7XXXXXXXXXX` phone, or `null` when the input is not a valid Russian number.
 * @remarks Shared by the API and the web login form. See {@link http://localhost:3002/docs/features/auth#phone | Phone normalization}.
 */
export function normalizePhoneInput(rawPhone: string): string | null {
  const digits = rawPhone.replace(/\D/g, '');

  if (digits.length === 11 && (digits.startsWith('7') || digits.startsWith('8'))) {
    return `+7${digits.slice(1)}`;
  }
  if (digits.length === 10) {
    return `+7${digits}`;
  }
  return null;
}

/**
 * Zod schema for phone input fields: accepts raw user input and normalizes it to `+7XXXXXXXXXX`.
 *
 * @remarks On invalid input reports a custom issue; the output is always a canonical phone. See {@link http://localhost:3002/docs/features/auth#phone | Phone normalization}.
 */
export const phoneInputSchema = z.string().transform((rawPhone, ctx) => {
  const normalizedPhone = normalizePhoneInput(rawPhone);
  if (normalizedPhone === null) {
    ctx.addIssue({
      code: 'custom',
      message: 'Phone must be a Russian number in +7XXXXXXXXXX format',
    });
    return z.NEVER;
  }
  return normalizedPhone;
});

/**
 * UUID v4-compatible identifier used by every entity.
 *
 * @remarks See {@link http://localhost:3002/docs/architecture/domain-model | Domain model}.
 */
export const uuidSchema = z.uuid();

/**
 * ISO-8601 timestamp with an explicit timezone (`Z` or numeric offset).
 *
 * @remarks Storage is always UTC (`timestamptz`); see {@link http://localhost:3002/docs/adr/002-time-handling | Time handling}.
 */
export const isoDateTimeSchema = z.iso.datetime({ offset: true });

/**
 * Non-negative integer amount in minor units (kopecks for RUB).
 *
 * @remarks See {@link http://localhost:3002/docs/architecture/domain-model#money | Money}.
 */
export const minorUnitsSchema = z.number().int().min(0);

/**
 * Strictly positive integer amount in minor units (kopecks for RUB).
 *
 * @remarks See {@link http://localhost:3002/docs/architecture/domain-model#money | Money}.
 */
export const positiveMinorUnitsSchema = z.number().int().positive();

/**
 * IANA timezone identifier, for example `Europe/Moscow`.
 *
 * @remarks See {@link http://localhost:3002/docs/adr/002-time-handling | Time handling}.
 */
export const timezoneSchema = z
  .string()
  .min(1)
  .max(64)
  .refine((timezone) => {
    try {
      new Intl.DateTimeFormat('en-US', { timeZone: timezone });
      return true;
    } catch {
      return false;
    }
  }, 'Invalid IANA timezone');

/**
 * ISO day of week: 1 = Monday, 7 = Sunday.
 *
 * @remarks See {@link http://localhost:3002/docs/architecture/domain-model | Domain model}.
 */
export const dayOfWeekSchema = z.number().int().min(1).max(7);

/**
 * Minute of day in the business timezone, `0` is 00:00 and `1440` is 24:00.
 *
 * @remarks See {@link http://localhost:3002/docs/adr/002-time-handling | Time handling}.
 */
export const minuteOfDaySchema = z.number().int().min(0).max(1440);

/**
 * Four-digit one-time password (test code `0000` in the prototype).
 *
 * @remarks See {@link http://localhost:3002/docs/features/auth | Authentication}.
 */
export const otpCodeSchema = z.string().regex(/^\d{4}$/, 'Code must contain exactly 4 digits');

/**
 * Promo code value: trimmed, upper-cased, 3–32 latin characters, digits, `_` or `-`.
 *
 * @remarks See {@link http://localhost:3002/docs/features/promo-codes | Promo codes}.
 */
export const promoCodeValueSchema = z
  .string()
  .trim()
  .min(3)
  .max(32)
  .regex(/^[A-Za-z0-9_-]+$/, 'Promo code may contain latin letters, digits, "_" and "-"')
  .transform((promoCode) => promoCode.toUpperCase());
