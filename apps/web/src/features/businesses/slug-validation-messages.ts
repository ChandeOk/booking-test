import { businessSlugSchema } from '@booking/contracts';

/**
 * Returns a Russian validation message for a raw slug input.
 *
 * @param rawSlug - Slug field value typed by the user.
 * @returns Russian message explaining why the slug is invalid, or `null` when `businessSlugSchema` accepts it.
 * @remarks Mirrors `businessSlugSchema` (length 3–40, latin lowercase/digits/hyphens, reserved words). See {@link http://localhost:3002/docs/features/businesses-and-halls#slug | Business slug}.
 */
export function getSlugValidationMessage(rawSlug: string): string | null {
  if (rawSlug.trim() === '') {
    return 'Укажите адрес для публичной ссылки.';
  }
  const parsedSlug = businessSlugSchema.safeParse(rawSlug);
  if (parsedSlug.success) {
    return null;
  }
  const firstIssue = parsedSlug.error.issues[0];
  if (firstIssue === undefined) {
    return 'Проверьте адрес публичной ссылки.';
  }
  switch (firstIssue.code) {
    case 'too_small':
      return 'Адрес должен содержать минимум 3 символа.';
    case 'too_big':
      return 'Адрес должен быть не длиннее 40 символов.';
    default: {
      if (firstIssue.message.includes('reserved')) {
        return 'Этот адрес зарезервирован системой — выберите другой.';
      }
      return 'Используйте только латинские буквы, цифры и дефис (без пробелов и подчёркиваний).';
    }
  }
}
