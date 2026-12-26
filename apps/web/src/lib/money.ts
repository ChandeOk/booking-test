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
 * @param rawRubles - User input in rubles: `1500`, `1 500`, `1500,50`, `1500.5`, `0`.
 * @param options - `allowZero: true` accepts `0` (used by free pricing rules).
 * @returns Integer amount in kopecks, or `null` when the input is not a non-negative number with at most 2 decimal digits.
 * @remarks By default the rate must be strictly positive (hall base rate); pricing rules allow `0`. See {@link http://localhost:3002/docs/features/pricing#model | Pricing model}.
 */
export function parseRublesToKopecks(
  rawRubles: string,
  options: { readonly allowZero?: boolean } = {},
): number | null {
  const normalizedRubles = rawRubles.replace(/[\s\u00A0\u202F]/g, '').replace(',', '.');
  if (!/^\d+(?:\.\d{1,2})?$/.test(normalizedRubles)) {
    return null;
  }
  const rubles = Number(normalizedRubles);
  const minimumRubles = options.allowZero === true ? 0 : Number.MIN_VALUE;
  if (!Number.isFinite(rubles) || rubles < minimumRubles) {
    return null;
  }
  const kopecks = Math.round(rubles * KOPECKS_PER_RUBLE);
  const minimumKopecks = options.allowZero === true ? 0 : 1;
  if (!Number.isSafeInteger(kopecks) || kopecks < minimumKopecks) {
    return null;
  }
  return kopecks;
}
