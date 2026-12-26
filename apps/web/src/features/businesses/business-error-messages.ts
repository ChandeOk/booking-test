import { ApiRequestError } from '../../lib/api-client';

/**
 * Converts an API or network error into a Russian user-facing message for business forms.
 *
 * @param error - Error thrown by a business mutation or query (`ApiRequestError` or unknown).
 * @returns Human-readable message for the current error code.
 * @remarks See {@link http://localhost:3002/docs/features/businesses-and-halls#errors | Business and hall errors}.
 */
export function getBusinessErrorMessage(error: unknown): string {
  if (!(error instanceof ApiRequestError)) {
    return 'Не удалось выполнить запрос. Проверьте подключение и попробуйте ещё раз.';
  }

  switch (error.code) {
    case 'BUSINESS_SLUG_TAKEN':
      return 'Этот адрес уже занят — выберите другой.';
    case 'FORBIDDEN':
      return 'Менять настройки бизнеса может только владелец.';
    case 'BUSINESS_NOT_FOUND':
      return 'Бизнес не найден или недоступен.';
    case 'VALIDATION_FAILED':
      return 'Проверьте правильность заполнения полей.';
    case 'NETWORK_ERROR':
      return 'Не удалось связаться с сервером. Проверьте подключение и попробуйте ещё раз.';
    default:
      return 'Не удалось сохранить бизнес. Попробуйте ещё раз.';
  }
}
