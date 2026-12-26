import { z } from 'zod';

/**
 * Minimum length of a public business slug.
 *
 * @remarks See {@link http://localhost:3002/docs/features/businesses-and-halls#slug | Business slug}.
 */
export const BUSINESS_SLUG_MIN_LENGTH = 3;

/**
 * Maximum length of a public business slug.
 *
 * @remarks See {@link http://localhost:3002/docs/features/businesses-and-halls#slug | Business slug}.
 */
export const BUSINESS_SLUG_MAX_LENGTH = 40;

/**
 * Slugs that collide with web routes and API prefixes and therefore cannot be used by a business.
 *
 * @remarks Checked by `businessSlugSchema` and by the slug generator on the client. See {@link http://localhost:3002/docs/features/businesses-and-halls#slug | Business slug}.
 */
export const RESERVED_BUSINESS_SLUGS = [
  'account',
  'admin',
  'api',
  'assets',
  'auth',
  'book',
  'businesses',
  'docs',
  'halls',
  'health',
  'login',
  'logout',
  'me',
  'new',
  'onboarding',
  'settings',
  'static',
  'ui-kit',
] as const;

const reservedBusinessSlugSet: ReadonlySet<string> = new Set(RESERVED_BUSINESS_SLUGS);

/** Cyrillic → latin mapping used to build readable slugs from Russian business names. */
const CYRILLIC_TO_LATIN: Readonly<Record<string, string>> = {
  а: 'a',
  б: 'b',
  в: 'v',
  г: 'g',
  д: 'd',
  е: 'e',
  ё: 'e',
  ж: 'zh',
  з: 'z',
  и: 'i',
  й: 'y',
  к: 'k',
  л: 'l',
  м: 'm',
  н: 'n',
  о: 'o',
  п: 'p',
  р: 'r',
  с: 's',
  т: 't',
  у: 'u',
  ф: 'f',
  х: 'kh',
  ц: 'ts',
  ч: 'ch',
  ш: 'sh',
  щ: 'shch',
  ъ: '',
  ы: 'y',
  ь: '',
  э: 'e',
  ю: 'yu',
  я: 'ya',
  і: 'i',
  ї: 'yi',
  є: 'ye',
  ґ: 'g',
};

/**
 * Checks whether a slug is reserved for web routes or API prefixes.
 *
 * @param slug - Candidate slug in any case; surrounding spaces are ignored.
 * @returns `true` when the slug cannot be assigned to a business.
 * @remarks See {@link http://localhost:3002/docs/features/businesses-and-halls#slug | Business slug}.
 */
export function isReservedBusinessSlug(slug: string): boolean {
  return reservedBusinessSlugSet.has(slug.trim().toLowerCase());
}

/**
 * Transliterates Cyrillic characters to latin; other characters are returned unchanged.
 *
 * @param text - Source text (for example a Russian business name).
 * @returns Text where every Cyrillic letter is replaced with its latin equivalent.
 * @remarks Used by {@link normalizeBusinessSlug} and {@link generateBusinessSlugFromName}. See {@link http://localhost:3002/docs/features/businesses-and-halls#slug | Business slug}.
 */
export function transliterateToLatin(text: string): string {
  let result = '';
  for (const character of text.toLowerCase()) {
    const replacement = CYRILLIC_TO_LATIN[character];
    result += replacement === undefined ? character : replacement;
  }
  return result;
}

/**
 * Normalizes free-form text into the canonical slug shape: latin lowercase, digits and single hyphens, 3–40 characters.
 *
 * @param rawSlug - User input or business name: spaces, underscores, punctuation and Cyrillic are converted.
 * @returns Normalized slug without leading or trailing hyphens; may be shorter than 3 characters (or empty) when the input has no usable letters.
 * @remarks Does not check reserved words; validate the result with `businessSlugSchema` or `isReservedBusinessSlug`. See {@link http://localhost:3002/docs/features/businesses-and-halls#slug | Business slug}.
 */
export function normalizeBusinessSlug(rawSlug: string): string {
  const latinSlug = transliterateToLatin(rawSlug);
  const hyphenatedSlug = latinSlug.replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  if (hyphenatedSlug.length <= BUSINESS_SLUG_MAX_LENGTH) {
    return hyphenatedSlug;
  }
  return hyphenatedSlug.slice(0, BUSINESS_SLUG_MAX_LENGTH).replace(/-+$/, '');
}

/**
 * Generates a suggested public slug from a business name.
 *
 * @param businessName - Business name in Russian or latin.
 * @returns Normalized latin slug (`«Зал Победы»` → `zal-pobedy`); may be shorter than 3 characters when the name has no usable letters.
 * @remarks Purely a suggestion: the administrator can edit it before saving. See {@link http://localhost:3002/docs/features/onboarding#slug | Onboarding slug}.
 */
export function generateBusinessSlugFromName(businessName: string): string {
  return normalizeBusinessSlug(businessName);
}

/**
 * Public business slug used in the booking link `/book/<slug>`.
 *
 * @remarks Lowercase latin letters, digits and single hyphens, 3–40 characters, not a reserved route word. See {@link http://localhost:3002/docs/features/businesses-and-halls#slug | Business slug}.
 */
export const businessSlugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(BUSINESS_SLUG_MIN_LENGTH)
  .max(BUSINESS_SLUG_MAX_LENGTH)
  .regex(
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    'Slug may contain lowercase latin letters, digits and hyphens',
  )
  .refine((slug) => !isReservedBusinessSlug(slug), 'Slug is reserved');
