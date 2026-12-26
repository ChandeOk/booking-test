const KOPECKS_PER_RUBLE = 100;

/**
 * Formats an amount in kopecks as a Russian ruble string, for example `1500` → `15 ₽`, `150000` → `1 500 ₽`.
 *
 * @param kopecks - Amount in minor units (kopecks).
 * @returns Localized amount with the ruble symbol.
 * @remarks All money in the API is stored in kopecks; see {@link http://localhost:3002/docs/architecture/domain-model#money | Money}.
 */
export function formatKopecksAsRubles(kopecks: number): string {
  const rubles = kopecks / KOPECKS_PER_RUBLE;
  return new Intl.NumberFormat('ru-RU', {
    style: 'currency',
    currency: 'RUB',
    minimumFractionDigits: Number.isInteger(rubles) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(rubles);
}

/**
 * Formats an amount in kopecks for a numeric input value without the currency sign, for example `150000` → `1500`.
 *
 * @param kopecks - Amount in minor units (kopecks).
 * @returns Plain decimal ruble string suitable for `<Input>`.
 * @remarks See {@link http://localhost:3002/docs/features/businesses-and-halls#halls | Halls}.
 */
export function formatKopecksAsRublesInput(kopecks: number): string {
  const rubles = kopecks / KOPECKS_PER_RUBLE;
  if (Number.isInteger(rubles)) {
    return String(rubles);
  }
  return rubles.toFixed(2);
}

/**
 * Parses a ruble input value into kopecks.
 *
 * @param rawRubles - User input in rubles: `1500`, `1 500`, `1500,50`, `1500.5`.
 * @returns Positive integer amount in kopecks, or `null` when the input is not a positive number with at most 2 decimal digits.
 * @remarks See {@link http://localhost:3002/docs/features/businesses-and-halls#halls | Halls}.
 */
export function parseRublesToKopecks(rawRubles: string): number | null {
  const normalizedRubles = rawRubles.replace(/[\s\u00A0\u202F]/g, '').replace(',', '.');
  if (!/^\d+(?:\.\d{1,2})?$/.test(normalizedRubles)) {
    return null;
  }
  const rubles = Number(normalizedRubles);
  if (!Number.isFinite(rubles) || rubles <= 0) {
    return null;
  }
  const kopecks = Math.round(rubles * KOPECKS_PER_RUBLE);
  if (!Number.isSafeInteger(kopecks) || kopecks <= 0) {
    return null;
  }
  return kopecks;
}
