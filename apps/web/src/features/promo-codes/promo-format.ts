import type { PromoCode } from '@booking/contracts';
import { DateTime } from 'luxon';
import { formatKopecksAsRubles } from '../../lib/money';

const LOCAL_DATE_TIME_FORMAT = "yyyy-MM-dd'T'HH:mm";

/**
 * Formats the discount of a promo code for the admin list, for example `10 %` or `300 ₽`.
 *
 * @param promoCode - Discount type and value of the promo code.
 * @returns Russian label of the discount value.
 * @remarks Percent values are shown as `%`, fixed values as rubles. See {@link http://localhost:3002/docs/features/promo-codes#discount-types | Promo code discount types}.
 */
export function formatPromoDiscountValue(
  promoCode: Pick<PromoCode, 'discountType' | 'discountValue'>,
): string {
  if (promoCode.discountType === 'percent') {
    return `${promoCode.discountValue} %`;
  }
  return formatKopecksAsRubles(promoCode.discountValue);
}

/**
 * Formats a UTC ISO instant as a local date and time in the business timezone.
 *
 * @param isoInstant - ISO-8601 timestamp.
 * @param businessTimeZone - IANA timezone of the business.
 * @returns Local `dd.MM.yyyy HH:mm` label.
 * @remarks See {@link http://localhost:3002/docs/features/promo-codes#frontend | Promo codes frontend}.
 */
export function formatPromoDateTime(isoInstant: string, businessTimeZone: string): string {
  const localDateTime = DateTime.fromISO(isoInstant, { setZone: true }).setZone(businessTimeZone);
  if (!localDateTime.isValid) {
    return isoInstant;
  }
  return localDateTime.toFormat('dd.MM.yyyy HH:mm');
}

/**
 * Formats the validity window of a promo code in the business timezone.
 *
 * @param promoCode - Promo code with optional `validFrom` and `validTo`.
 * @param businessTimeZone - IANA timezone of the business.
 * @returns `Без ограничения срока`, `с …`, `до …` or `… — …`.
 * @remarks `validFrom` is inclusive and `validTo` is exclusive in the API. See {@link http://localhost:3002/docs/features/promo-codes#eligibility | Promo code eligibility}.
 */
export function formatPromoValidityPeriod(
  promoCode: Pick<PromoCode, 'validFrom' | 'validTo'>,
  businessTimeZone: string,
): string {
  if (promoCode.validFrom === null && promoCode.validTo === null) {
    return 'Без ограничения срока';
  }
  if (promoCode.validFrom !== null && promoCode.validTo !== null) {
    return `${formatPromoDateTime(promoCode.validFrom, businessTimeZone)} — ${formatPromoDateTime(promoCode.validTo, businessTimeZone)}`;
  }
  if (promoCode.validFrom !== null) {
    return `с ${formatPromoDateTime(promoCode.validFrom, businessTimeZone)}`;
  }
  if (promoCode.validTo !== null) {
    return `до ${formatPromoDateTime(promoCode.validTo, businessTimeZone)}`;
  }
  return 'Без ограничения срока';
}

/**
 * Formats the usage counter of a promo code, for example `3 / 100` or `3 / без лимита`.
 *
 * @param promoCode - Promo code with `usedCount` and optional `maxUses`.
 * @returns Russian usage label.
 * @remarks See {@link http://localhost:3002/docs/features/promo-codes#limits | Promo code limits}.
 */
export function formatPromoUsage(promoCode: Pick<PromoCode, 'usedCount' | 'maxUses'>): string {
  if (promoCode.maxUses === null) {
    return `${promoCode.usedCount} / без лимита`;
  }
  return `${promoCode.usedCount} / ${promoCode.maxUses}`;
}

/**
 * Formats the minimum booking amount of a promo code.
 *
 * @param promoCode - Promo code with optional `minBookingAmount` in kopecks.
 * @returns `Без минимальной суммы` or `от 1 500 ₽`.
 * @remarks The minimum is compared with the booking base amount before the discount. See {@link http://localhost:3002/docs/features/promo-codes#eligibility | Promo code eligibility}.
 */
export function formatPromoMinAmount(promoCode: Pick<PromoCode, 'minBookingAmount'>): string {
  if (promoCode.minBookingAmount === null) {
    return 'Без минимальной суммы';
  }
  return `от ${formatKopecksAsRubles(promoCode.minBookingAmount)}`;
}

/**
 * Converts a UTC ISO instant to a `datetime-local` input value in the business timezone.
 *
 * @param isoInstant - ISO-8601 timestamp or `null`.
 * @param businessTimeZone - IANA timezone of the business.
 * @returns `YYYY-MM-DDTHH:mm` in the business timezone or an empty string.
 * @remarks Used by the promo code form to prefill `validFrom` and `validTo`. See {@link http://localhost:3002/docs/features/promo-codes#frontend | Promo codes frontend}.
 */
export function promoInstantToLocalDateTimeInput(
  isoInstant: string | null,
  businessTimeZone: string,
): string {
  if (isoInstant === null) {
    return '';
  }
  const localDateTime = DateTime.fromISO(isoInstant, { setZone: true }).setZone(businessTimeZone);
  if (!localDateTime.isValid) {
    return '';
  }
  return localDateTime.toFormat(LOCAL_DATE_TIME_FORMAT);
}

/**
 * Converts a `datetime-local` input value in the business timezone to a UTC ISO instant.
 *
 * @param localInput - `YYYY-MM-DDTHH:mm` value from a `datetime-local` input.
 * @param businessTimeZone - IANA timezone of the business.
 * @returns UTC ISO string with `Z` or `null` when the input is not a real local date and time.
 * @remarks See {@link http://localhost:3002/docs/features/promo-codes#frontend | Promo codes frontend}.
 */
export function localDateTimeInputToIso(
  localInput: string,
  businessTimeZone: string,
): string | null {
  const localDateTime = DateTime.fromISO(localInput, { zone: businessTimeZone });
  if (!localDateTime.isValid) {
    return null;
  }
  if (localDateTime.toFormat(LOCAL_DATE_TIME_FORMAT) !== localInput) {
    return null;
  }
  return localDateTime.toUTC().toISO();
}
