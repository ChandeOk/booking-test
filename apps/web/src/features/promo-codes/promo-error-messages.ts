import { ApiRequestError } from '../../lib/api-client';

/**
 * Converts an API or network error into a Russian user-facing message for the admin promo code form.
 *
 * @param error - Error thrown by a promo code mutation or query (`ApiRequestError` or unknown).
 * @returns Human-readable message for the current error code.
 * @remarks See {@link http://localhost:3002/docs/features/promo-codes#errors | Promo code errors}.
 */
export function getPromoCodeErrorMessage(error: unknown): string {
  if (!(error instanceof ApiRequestError)) {
    return 'Не удалось выполнить запрос. Проверьте подключение и попробуйте ещё раз.';
  }

  switch (error.code) {
    case 'PROMO_CODE_TAKEN':
      return 'Такой код уже используется в этом бизнесе. Придумайте другой код.';
    case 'PROMO_CODE_INVALID':
      return 'Проверьте параметры промокода: процент — от 1 до 100, значение больше 0, дата окончания позже даты начала.';
    case 'PROMO_CODE_NOT_FOUND':
      return 'Промокод не найден — возможно, его уже изменили. Обновите список.';
    case 'VALIDATION_FAILED':
      return 'Проверьте поля формы: код из 3–32 латинских букв, цифр, «_» или «-»; значение, лимит и минимальная сумма — корректные числа.';
    case 'UNAUTHORIZED':
      return 'Сессия истекла — войдите заново.';
    case 'FORBIDDEN':
      return 'Недостаточно прав для управления промокодами.';
    case 'BUSINESS_NOT_FOUND':
      return 'Бизнес не найден или недоступен.';
    case 'NETWORK_ERROR':
      return 'Не удалось связаться с сервером. Проверьте подключение и попробуйте ещё раз.';
    default:
      return 'Не удалось выполнить операцию с промокодом. Попробуйте ещё раз.';
  }
}

/**
 * Returns a Russian message when the error is a promo code rejection from a quote or booking endpoint.
 *
 * @param error - Error thrown by a quote query or booking mutation.
 * @returns User-facing message for `PROMO_CODE_*` codes or `null` for any other error.
 * @remarks Shared by the promo code field, booking dialogs and the pricing calculator. See {@link http://localhost:3002/docs/features/promo-codes#errors | Promo code errors}.
 */
export function getPromoCodeRejectionMessage(error: unknown): string | null {
  if (!(error instanceof ApiRequestError)) {
    return null;
  }

  switch (error.code) {
    case 'PROMO_CODE_NOT_FOUND':
      return 'Промокод не найден. Проверьте код.';
    case 'PROMO_CODE_INACTIVE':
      return 'Промокод неактивен или ещё не начал действовать.';
    case 'PROMO_CODE_EXPIRED':
      return 'Срок действия промокода истёк.';
    case 'PROMO_CODE_LIMIT_REACHED':
      return 'Лимит использований промокода исчерпан.';
    case 'PROMO_CODE_MIN_AMOUNT':
      return 'Сумма брони меньше минимальной для этого промокода.';
    case 'PROMO_CODE_INVALID':
      return 'Промокод настроен некорректно — обратитесь к администратору.';
    case 'PROMO_CODE_TAKEN':
      return 'Такой код уже используется в этом бизнесе.';
    default:
      return null;
  }
}

/**
 * Checks whether an error is any `PROMO_CODE_*` error.
 *
 * @param error - Error thrown by a quote query or booking mutation.
 * @returns `true` when the error code starts with `PROMO_CODE_`.
 * @remarks Used by `useAppliedPromoCode` to drop a promo code that stopped being applicable after the interval changed. See {@link http://localhost:3002/docs/features/promo-codes#frontend | Promo codes frontend}.
 */
export function isPromoCodeError(error: unknown): boolean {
  return error instanceof ApiRequestError && error.code.startsWith('PROMO_CODE_');
}
