import { ApiRequestError } from '../../lib/api-client';

/**
 * Converts an API or network error into a Russian user-facing message for hall and schedule forms.
 *
 * @param error - Error thrown by a hall or schedule mutation/query (`ApiRequestError` or unknown).
 * @returns Human-readable message for the current error code.
 * @remarks See {@link http://localhost:3002/docs/features/businesses-and-halls#errors | Business and hall errors}.
 */
export function getHallErrorMessage(error: unknown): string {
  if (!(error instanceof ApiRequestError)) {
    return 'Не удалось выполнить запрос. Проверьте подключение и попробуйте ещё раз.';
  }

  switch (error.code) {
    case 'HALL_NAME_TAKEN':
      return 'Зал с таким названием уже есть в этом бизнесе.';
    case 'HALL_NOT_FOUND':
      return 'Зал не найден или недоступен.';
    case 'SCHEDULE_INVALID':
      return 'Проверьте расписание: для рабочих дней время закрытия должно быть позже открытия.';
    case 'VALIDATION_FAILED':
      return 'Проверьте правильность заполнения полей.';
    case 'BUSINESS_NOT_FOUND':
      return 'Бизнес не найден или недоступен.';
    case 'NETWORK_ERROR':
      return 'Не удалось связаться с сервером. Проверьте подключение и попробуйте ещё раз.';
    default:
      return 'Не удалось сохранить изменения. Попробуйте ещё раз.';
  }
}
